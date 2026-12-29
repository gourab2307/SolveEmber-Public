import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { execute, withTransaction } from '../config/database.js';
import { config } from '../config/env.js';
import { brevoEmailService } from './brevo-email-service.js';

export class OtpFlowError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const toSql = date => new Date(date).toISOString().slice(0, 23).replace('T', ' ');
const fromSql = value => value instanceof Date ? value.getTime() : Date.parse(String(value).replace(' ', 'T') + 'Z');
const fakeChallenge = () => randomUUID();
const maskEmail = email => email.replace(/^([^@])[^@]*(?=@)/, '$1***');

export function createEmailOtpService({ query = execute, transaction = withTransaction, emailer = brevoEmailService, settings = config.email, now = () => Date.now() } = {}) {
  const secret = settings.otpSecret;
  const digest = value => createHmac('sha256', secret).update(value).digest('hex');
  const otpHash = (id, email, purpose, code) => digest(`otp:${purpose}:${id}:${email}:${code}`);
  const authHash = token => digest(`reset-authorization:${token}`);
  const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  async function ready() {
    if (!settings.enabled || !secret || secret.length < 32 || !settings.apiKey || !settings.senderEmail) return false;
    try {
      const [lock] = await query('SELECT id FROM email_delivery_lock WHERE id = 1');
      await query('SELECT challenge_id, email, purpose, otp_hmac, pending_name, pending_password_hash, user_id, delivery_state, attempts, expires_at, resend_after, consumed_at FROM email_challenges LIMIT 0');
      await query('SELECT authorization_hash, challenge_id, user_id, expires_at, consumed_at FROM password_reset_authorizations LIMIT 0');
      await query('SELECT scope_kind, scope_hash, day_utc, reserved_sends FROM email_send_windows LIMIT 0');
      return lock.length === 1;
    } catch { return false; }
  }
  async function requireReady() { if (!await ready()) throw new OtpFlowError('unavailable'); }
  async function clock(db) {
    const [rows] = await db.execute("SELECT DATE_FORMAT(UTC_TIMESTAMP(6), '%Y-%m-%d %H:%i:%s.%f') AS utc_now");
    if (!rows[0]?.utc_now) throw new OtpFlowError('unavailable');
    return rows[0].utc_now;
  }
  async function reserveSend(db, email, current) {
    const day = current.slice(0, 10);
    for (const item of [
      { scope: 'global', hash: '0'.repeat(64), limit: settings.dailyGlobalLimit },
      { scope: 'address', hash: digest(`email-budget:${email}`), limit: settings.dailyAddressLimit },
    ]) {
      const [rows] = await db.execute('SELECT reserved_sends FROM email_send_windows WHERE scope_kind = ? AND scope_hash = ? AND day_utc = ? FOR UPDATE', [item.scope, item.hash, day]);
      if (Number(rows[0]?.reserved_sends ?? 0) >= item.limit) throw new OtpFlowError('email_limit');
      await db.execute('INSERT INTO email_send_windows (scope_kind, scope_hash, day_utc, reserved_sends) VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE reserved_sends = reserved_sends + 1', [item.scope, item.hash, day]);
    }
  }
  async function deliver(id, email, purpose, code) {
    try {
      await emailer.send(email, purpose, code);
      const [result] = await query("UPDATE email_challenges SET delivery_state = 'sent' WHERE challenge_id = ? AND delivery_state = 'pending'", [id]);
      if (result.affectedRows !== 1) throw new OtpFlowError('unavailable');
    } catch {
      try { await query("UPDATE email_challenges SET delivery_state = 'failed' WHERE challenge_id = ? AND delivery_state = 'pending'", [id]); } catch {}
      throw new OtpFlowError('delivery_unavailable');
    }
  }
  async function start({ name = null, email, password = null, purpose }) {
    await requireReady();
    const passwordHash = purpose === 'registration' ? await bcrypt.hash(password, 12) : null;
    let prepared;
    try {
      prepared = await transaction(async db => {
        const [lock] = await db.execute('SELECT id FROM email_delivery_lock WHERE id = 1 FOR UPDATE');
        if (lock.length !== 1) throw new OtpFlowError('unavailable');
        const current = await clock(db);
        const [users] = await db.execute('SELECT user_id, auth_provider, account_status FROM users WHERE email = ?', [email]);
        const user = users[0];
        if ((purpose === 'registration' && user) || (purpose === 'password_reset' && (!user || user.auth_provider !== 'local' || user.account_status !== 'active'))) return { id: fakeChallenge(), ignored: true };
        const [old] = await db.execute("SELECT challenge_id, DATE_FORMAT(resend_after, '%Y-%m-%d %H:%i:%s.%f') AS resend_after, consumed_at FROM email_challenges WHERE email = ? AND purpose = ? FOR UPDATE", [email, purpose]);
        if (old[0] && !old[0].consumed_at && fromSql(old[0].resend_after) > fromSql(current)) throw new OtpFlowError('cooldown');
        await reserveSend(db, email, current);
        const id = randomUUID(), code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        const expiresAt = toSql(fromSql(current) + 5 * 60_000);
        const resendAfter = toSql(fromSql(current) + 60_000);
        await db.execute(`INSERT INTO email_challenges (challenge_id, email, purpose, otp_hmac, pending_name, pending_password_hash, user_id, delivery_state, attempts, expires_at, resend_after, consumed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, NULL)
          ON DUPLICATE KEY UPDATE challenge_id = VALUES(challenge_id), otp_hmac = VALUES(otp_hmac), pending_name = VALUES(pending_name), pending_password_hash = VALUES(pending_password_hash), user_id = VALUES(user_id), delivery_state = 'pending', attempts = 0, expires_at = VALUES(expires_at), resend_after = VALUES(resend_after), consumed_at = NULL`,
        [id, email, purpose, otpHash(id, email, purpose, code), name, passwordHash, user?.user_id ?? null, expiresAt, resendAfter]);
        return { id, code };
      });
    } catch (error) { if (error instanceof OtpFlowError) throw error; throw new OtpFlowError('unavailable'); }
    if (!prepared.ignored) await deliver(prepared.id, email, purpose, prepared.code);
    return { challenge_id: prepared.id, masked_email: maskEmail(email), expires_in_seconds: 300, resend_in_seconds: 60 };
  }
  async function resend({ challengeId, purpose }) {
    await requireReady();
    let prepared;
    try {
      prepared = await transaction(async db => {
        const [lock] = await db.execute('SELECT id FROM email_delivery_lock WHERE id = 1 FOR UPDATE');
        if (lock.length !== 1) throw new OtpFlowError('unavailable');
        const current = await clock(db);
        const [rows] = await db.execute("SELECT challenge_id, email, purpose, DATE_FORMAT(resend_after, '%Y-%m-%d %H:%i:%s.%f') AS resend_after, consumed_at, attempts FROM email_challenges WHERE challenge_id = ? AND purpose = ? FOR UPDATE", [challengeId, purpose]);
        const row = rows[0];
        if (!row || row.consumed_at || Number(row.attempts) >= 5) throw new OtpFlowError('invalid_code');
        if (fromSql(row.resend_after) > fromSql(current)) throw new OtpFlowError('cooldown');
        await reserveSend(db, row.email, current);
        const id = randomUUID(), code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        await db.execute("UPDATE email_challenges SET challenge_id = ?, otp_hmac = ?, delivery_state = 'pending', attempts = 0, expires_at = ?, resend_after = ? WHERE challenge_id = ?", [id, otpHash(id, row.email, purpose, code), toSql(fromSql(current) + 5 * 60_000), toSql(fromSql(current) + 60_000), challengeId]);
        return { id, code, email: row.email };
      });
    } catch (error) { if (error instanceof OtpFlowError) throw error; throw new OtpFlowError('unavailable'); }
    await deliver(prepared.id, prepared.email, purpose, prepared.code);
    return { challenge_id: prepared.id, masked_email: maskEmail(prepared.email), expires_in_seconds: 300, resend_in_seconds: 60 };
  }
  async function verify({ challengeId, purpose, code }) {
    await requireReady();
    try {
      const outcome = await transaction(async db => {
        const [rows] = await db.execute("SELECT challenge_id, email, purpose, otp_hmac, pending_name, pending_password_hash, user_id, delivery_state, attempts, DATE_FORMAT(expires_at, '%Y-%m-%d %H:%i:%s.%f') AS expires_at, consumed_at FROM email_challenges WHERE challenge_id = ? AND purpose = ? FOR UPDATE", [challengeId, purpose]);
        const row = rows[0], current = await clock(db);
        if (!row || row.consumed_at || row.delivery_state !== 'sent' || Number(row.attempts) >= 5 || fromSql(row.expires_at) <= fromSql(current)) return { invalid: true };
        if (!equal(row.otp_hmac, otpHash(challengeId, row.email, purpose, code))) {
          await db.execute('UPDATE email_challenges SET attempts = attempts + 1 WHERE challenge_id = ?', [challengeId]);
          return { invalid: true };
        }
        if (purpose === 'registration') {
          const [insert] = await db.execute("INSERT INTO users (name, email, password_hash, auth_provider, account_status) VALUES (?, ?, ?, 'local', 'active')", [row.pending_name, row.email, row.pending_password_hash]);
          await db.execute('UPDATE email_challenges SET consumed_at = UTC_TIMESTAMP(6) WHERE challenge_id = ? AND consumed_at IS NULL', [challengeId]);
          const [users] = await db.execute('SELECT user_id, name, email, auth_provider, account_status, created_at, session_version FROM users WHERE user_id = ?', [insert.insertId]);
          return { user: users[0] };
        }
        const token = randomBytes(32).toString('base64url');
        await db.execute('UPDATE email_challenges SET consumed_at = UTC_TIMESTAMP(6) WHERE challenge_id = ? AND consumed_at IS NULL', [challengeId]);
        await db.execute('INSERT INTO password_reset_authorizations (authorization_hash, challenge_id, user_id, expires_at) VALUES (?, ?, ?, ?)', [authHash(token), challengeId, row.user_id, toSql(fromSql(current) + 5 * 60_000)]);
        return { reset_token: token, expires_in_seconds: 300 };
      });
      if (outcome.invalid) throw new OtpFlowError('invalid_code');
      return outcome;
    } catch (error) { if (error instanceof OtpFlowError) throw error; throw new OtpFlowError('unavailable'); }
  }
  async function resetPassword(token, newPassword) {
    await requireReady();
    let email;
    try {
      email = await transaction(async db => {
        const [rows] = await db.execute("SELECT authorization_hash, user_id, DATE_FORMAT(expires_at, '%Y-%m-%d %H:%i:%s.%f') AS expires_at, consumed_at FROM password_reset_authorizations WHERE authorization_hash = ? FOR UPDATE", [authHash(token)]);
        const auth = rows[0], current = await clock(db);
        if (!auth || auth.consumed_at || fromSql(auth.expires_at) <= fromSql(current)) throw new OtpFlowError('invalid_authorization');
        const [users] = await db.execute("SELECT user_id, email, password_hash, session_version FROM users WHERE user_id = ? AND auth_provider = 'local' AND account_status = 'active' FOR UPDATE", [auth.user_id]);
        const user = users[0];
        if (!user) throw new OtpFlowError('invalid_authorization');
        if (await bcrypt.compare(newPassword, user.password_hash)) throw new OtpFlowError('unchanged');
        const hash = await bcrypt.hash(newPassword, 12);
        const [update] = await db.execute("UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE user_id = ? AND session_version = ? AND password_hash = ? AND auth_provider = 'local' AND account_status = 'active'", [hash, user.user_id, user.session_version, user.password_hash]);
        if (update.affectedRows !== 1) throw new OtpFlowError('invalid_authorization');
        await db.execute('UPDATE password_reset_authorizations SET consumed_at = UTC_TIMESTAMP(6) WHERE user_id = ? AND consumed_at IS NULL', [user.user_id]);
        await db.execute("UPDATE email_challenges SET consumed_at = UTC_TIMESTAMP(6) WHERE user_id = ? AND purpose = 'password_reset' AND consumed_at IS NULL", [user.user_id]);
        return user.email;
      });
    } catch (error) { if (error instanceof OtpFlowError) throw error; throw new OtpFlowError('unavailable'); }
    await notifyPasswordChanged(email);
    return true;
  }
  async function notifyPasswordChanged(email) {
    if (!settings.enabled || !await ready()) return false;
    try {
      await transaction(async db => {
        const [lock] = await db.execute('SELECT id FROM email_delivery_lock WHERE id = 1 FOR UPDATE');
        if (lock.length !== 1) throw new OtpFlowError('unavailable');
        await reserveSend(db, email, await clock(db));
      });
      await emailer.send(email, 'password_changed');
      return true;
    } catch { return false; }
  }
  async function cleanup() {
    if (!await ready()) return false;
    await transaction(async db => {
      await db.execute('DELETE FROM password_reset_authorizations WHERE expires_at < UTC_TIMESTAMP(6) - INTERVAL 1 DAY OR consumed_at < UTC_TIMESTAMP(6) - INTERVAL 1 DAY');
      await db.execute('DELETE FROM email_challenges WHERE expires_at < UTC_TIMESTAMP(6) - INTERVAL 1 DAY OR consumed_at < UTC_TIMESTAMP(6) - INTERVAL 1 DAY');
      await db.execute('DELETE FROM email_send_windows WHERE day_utc < UTC_DATE() - INTERVAL 40 DAY');
    });
    return true;
  }
  return { ready, startRegistration: input => start({ ...input, purpose: 'registration' }), startPasswordReset: email => start({ email, purpose: 'password_reset' }), resend, verify, resetPassword, notifyPasswordChanged, cleanup };
}

export const emailOtpService = createEmailOtpService();
