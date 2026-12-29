import { randomUUID } from 'node:crypto';
import { execute, withTransaction } from '../config/database.js';
import { executionConfig } from './execution-config.js';

export class QuotaError extends Error {
  constructor(code, resetAt = null) { super(code === 'quota_limit' ? 'Execution limit reached' : 'Execution usage accounting is unavailable'); this.code = code; this.resetAt = resetAt; }
}

// All windows are UTC, based on the database clock while holding the singleton InnoDB lock.
function windows(now, userId, limits) {
  const minute = now.slice(0, 16) + ':00';
  const day = now.slice(0, 10) + ' 00:00:00';
  const month = now.slice(0, 7) + '-01 00:00:00';
  const nextMinute = new Date(Date.parse(minute.replace(' ', 'T') + 'Z') + 60000).toISOString();
  const nextDay = new Date(Date.parse(day.replace(' ', 'T') + 'Z') + 86400000).toISOString();
  const nextMonth = new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)), 1)).toISOString();
  return [
    { scope: 'global', id: 0, kind: 'minute', start: minute, limit: limits.minuteGlobal, resetAt: nextMinute },
    { scope: 'global', id: 0, kind: 'day', start: day, limit: limits.dailyGlobal, resetAt: nextDay },
    { scope: 'global', id: 0, kind: 'month', start: month, limit: limits.monthlyGlobal, resetAt: nextMonth },
    { scope: 'user', id: userId, kind: 'day', start: day, limit: limits.dailyUser, resetAt: nextDay },
  ];
}

export function createExecutionQuota({ query = execute, transaction = withTransaction, limits = executionConfig.quota } = {}) {
  async function ready() {
    try {
      const [rows] = await query('SELECT id FROM execution_quota_lock WHERE id = 1');
      await query('SELECT reservation_id, user_id, state, minute_start, day_start, month_start FROM execution_quota_jobs LIMIT 0');
      await query('SELECT scope_kind, scope_id, window_kind, window_start, reserved_jobs, attempted_jobs, confirmed_jobs FROM execution_quota_windows LIMIT 0');
      return rows.length === 1;
    } catch { return false; }
  }
  async function current(db) {
    const [rows] = await db.execute("SELECT DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s') AS utc_now");
    if (!rows[0]?.utc_now) throw new Error('Missing database clock');
    return rows[0].utc_now;
  }
  async function counts(db, userId, lockRows = false) {
    const items = windows(await current(db), userId, limits);
    for (const item of items) {
      const [rows] = await db.execute(`SELECT reserved_jobs, attempted_jobs, confirmed_jobs FROM execution_quota_windows WHERE scope_kind = ? AND scope_id = ? AND window_kind = ? AND window_start = ?${lockRows ? ' FOR UPDATE' : ''}`, [item.scope, item.id, item.kind, item.start]);
      item.reserved = Number(rows[0]?.reserved_jobs ?? 0);
      item.attempted = Number(rows[0]?.attempted_jobs ?? 0);
      item.confirmed = Number(rows[0]?.confirmed_jobs ?? 0);
    }
    return items;
  }
  async function summary(userId) {
    if (!Number.isSafeInteger(userId) || userId < 1) throw new QuotaError('quota_unavailable');
    try {
      return await counts({ execute: query }, userId);
    } catch (error) { if (error instanceof QuotaError) throw error; throw new QuotaError('quota_unavailable'); }
  }
  async function check(userId) {
    const items = await summary(userId);
    const full = items.find(item => item.reserved >= item.limit);
    if (full) throw new QuotaError('quota_limit', full.resetAt);
    return items;
  }
  async function reserve(userId) {
    if (!Number.isSafeInteger(userId) || userId < 1) throw new QuotaError('quota_unavailable');
    try {
      const { reservationId, warnings } = await transaction(async db => {
        const [lock] = await db.execute('SELECT id FROM execution_quota_lock WHERE id = 1 FOR UPDATE');
        if (lock.length !== 1) throw new Error('Quota lock is missing');
        const items = await counts(db, userId, true);
        const full = items.find(item => item.reserved >= item.limit);
        if (full) throw new QuotaError('quota_limit', full.resetAt);
        const reservationId = randomUUID();
        const warnings = [];
        await db.execute("INSERT INTO execution_quota_jobs (reservation_id, user_id, state, minute_start, day_start, month_start, reserved_at) VALUES (?, ?, 'reserved', ?, ?, ?, UTC_TIMESTAMP(6))", [reservationId, userId, items[0].start, items[1].start, items[2].start]);
        for (const item of items) {
          await db.execute('INSERT INTO execution_quota_windows (scope_kind, scope_id, window_kind, window_start, reserved_jobs) VALUES (?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE reserved_jobs = reserved_jobs + 1', [item.scope, item.id, item.kind, item.start]);
          const next = item.reserved + 1;
          for (const threshold of [80, 95]) if (item.reserved < Math.ceil(item.limit * threshold / 100) && next >= Math.ceil(item.limit * threshold / 100)) {
            warnings.push(`Compiler quota ${threshold}%: ${item.scope} ${item.kind} ${next}/${item.limit} reserved jobs`);
          }
        }
        return { reservationId, warnings };
      });
      for (const warning of warnings) console.warn(warning);
      return reservationId;
    } catch (error) { if (error instanceof QuotaError) throw error; throw new QuotaError('quota_unavailable'); }
  }
  async function advance(reservationId, from, to, column) {
    try {
      await transaction(async db => {
        const [rows] = await db.execute("SELECT user_id, DATE_FORMAT(minute_start, '%Y-%m-%d %H:%i:%s') AS minute_start, DATE_FORMAT(day_start, '%Y-%m-%d %H:%i:%s') AS day_start, DATE_FORMAT(month_start, '%Y-%m-%d %H:%i:%s') AS month_start FROM execution_quota_jobs WHERE reservation_id = ? AND state = ? FOR UPDATE", [reservationId, from]);
        if (rows.length !== 1) throw new Error('Quota reservation is unavailable');
        const job = rows[0];
        await db.execute(`UPDATE execution_quota_jobs SET state = ?, ${column}_at = UTC_TIMESTAMP(6) WHERE reservation_id = ? AND state = ?`, [to, reservationId, from]);
        for (const [scope, id, kind, start] of [['global', 0, 'minute', job.minute_start], ['global', 0, 'day', job.day_start], ['global', 0, 'month', job.month_start], ['user', job.user_id, 'day', job.day_start]]) {
          const [result] = await db.execute(`UPDATE execution_quota_windows SET ${column}_jobs = ${column}_jobs + 1 WHERE scope_kind = ? AND scope_id = ? AND window_kind = ? AND window_start = ?`, [scope, id, kind, start]);
          if (result.affectedRows !== 1) throw new Error('Quota window is unavailable');
        }
      });
    } catch { throw new QuotaError('quota_unavailable'); }
  }
  return {
    ready, check, reserve,
    markAttempted: id => advance(id, 'reserved', 'attempted', 'attempted'),
    confirm: id => advance(id, 'attempted', 'confirmed', 'confirmed'),
    summary,
  };
}

export const executionQuota = createExecutionQuota();
