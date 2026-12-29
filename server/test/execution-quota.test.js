import test from 'node:test';
import assert from 'node:assert/strict';
import { createExecutionQuota } from '../src/judge/execution-quota.js';
import { createExecutionService } from '../src/judge/execution-service.js';
import { readExecutionConfig } from '../src/judge/execution-config.js';

test('OnlineCompiler quota defaults and integer overrides are validated', () => {
  const env = { JUDGE0_ENABLED: 'true', JUDGE0_PROVIDER: 'onlinecompiler', JUDGE0_BASE_URL: 'https://api.onlinecompiler.io/api/judge0', JUDGE0_AUTH_TOKEN: 'fixture-only' };
  assert.deepEqual(readExecutionConfig(env).quota, { monthlyGlobal: 90000, dailyGlobal: 3000, dailyUser: 150, minuteGlobal: 50 });
  assert.equal(readExecutionConfig({ ...env, JUDGE0_QUOTA_DAILY_USER_JOBS: '20', JUDGE0_MAX_CONCURRENT_JOBS: '2' }).quota.dailyUser, 20);
  assert.equal(readExecutionConfig({ ...env, JUDGE0_MAX_CONCURRENT_JOBS: '2' }).maxConcurrent, 2);
  assert.throws(() => readExecutionConfig({ ...env, JUDGE0_QUOTA_MONTHLY_GLOBAL_JOBS: '0' }));
  assert.throws(() => readExecutionConfig({ ...env, JUDGE0_QUOTA_MINUTE_GLOBAL_JOBS: '1.5' }));
});

function fixture(limits = { minuteGlobal: 3, dailyGlobal: 4, monthlyGlobal: 5, dailyUser: 2 }) {
  let now = '2026-12-28 23:59:00';
  let state = { windows: {}, jobs: {} };
  let chain = Promise.resolve();
  const key = (scope, id, kind, start) => `${scope}:${id}:${kind}:${start}`;
  function executor(copy) { return async (sql, params = []) => {
    if (sql.includes('FROM execution_quota_lock')) return [[{ id: 1 }]];
    if (sql.includes('DATE_FORMAT(UTC_TIMESTAMP()')) return [[{ utc_now: now }]];
    if (sql.startsWith('SELECT reserved_jobs')) return [[copy.windows[key(...params)] ?? null].filter(Boolean)];
    if (sql.startsWith('INSERT INTO execution_quota_jobs')) { const [id, userId, minute_start, day_start, month_start] = params; copy.jobs[id] = { user_id: userId, state: 'reserved', minute_start, day_start, month_start }; return [{ affectedRows: 1 }]; }
    if (sql.startsWith('INSERT INTO execution_quota_windows')) { const id = key(...params); const row = copy.windows[id] ??= { reserved_jobs: 0, attempted_jobs: 0, confirmed_jobs: 0 }; row.reserved_jobs++; return [{ affectedRows: 1 }]; }
    if (sql.includes('FROM execution_quota_jobs WHERE reservation_id')) { const job = copy.jobs[params[0]]; return [[job && job.state === params[1] ? job : null].filter(Boolean)]; }
    if (sql.startsWith('UPDATE execution_quota_jobs')) { copy.jobs[params[1]].state = params[0]; return [{ affectedRows: 1 }]; }
    if (sql.startsWith('UPDATE execution_quota_windows')) { const row = copy.windows[key(...params)]; if (!row) return [{ affectedRows: 0 }]; row[sql.includes('attempted_jobs') ? 'attempted_jobs' : 'confirmed_jobs']++; return [{ affectedRows: 1 }]; }
    if (sql.includes('FROM execution_quota_jobs LIMIT 0') || sql.includes('FROM execution_quota_windows LIMIT 0')) return [[]];
    throw new Error(`Unexpected SQL: ${sql}`);
  }; }
  const transaction = work => { const next = chain.then(async () => { const copy = structuredClone(state); const value = await work({ execute: executor(copy) }); state = copy; return value; }); chain = next.catch(() => {}); return next; };
  const quota = () => createExecutionQuota({ query: (...args) => executor(state)(...args), transaction, limits });
  return { quota, clock: value => { now = value; }, snapshot: () => structuredClone(state) };
}

test('atomic global and user limits survive service recreation and concurrent reservations', async () => {
  const f = fixture(); const q = f.quota();
  assert.equal(await q.ready(), true);
  const attempts = await Promise.allSettled([q.reserve(1), q.reserve(1), q.reserve(1), q.reserve(2)]);
  assert.equal(attempts.filter(x => x.status === 'fulfilled').length, 3);
  assert.equal(attempts.filter(x => x.reason?.code === 'quota_limit').length, 1);
  assert.equal((await f.quota().summary(1)).find(x => x.kind === 'minute').reserved, 3);
  await assert.rejects(q.reserve(2), error => error.code === 'quota_limit' && error.resetAt === '2026-12-29T00:00:00.000Z');
});

test('UTC minute, day and month budgets roll over independently', async () => {
  const f = fixture({ minuteGlobal: 10, dailyGlobal: 2, monthlyGlobal: 3, dailyUser: 10 }); const q = f.quota();
  await q.reserve(1); await q.reserve(2);
  await assert.rejects(q.reserve(3), error => error.code === 'quota_limit' && error.resetAt === '2026-12-29T00:00:00.000Z');
  f.clock('2026-12-29 00:00:00'); await q.reserve(3);
  await assert.rejects(q.reserve(1), error => error.code === 'quota_limit' && error.resetAt === '2027-01-01T00:00:00.000Z');
  f.clock('2027-01-01 00:00:00'); await q.reserve(1);
});

test('attempted and confirmed jobs are distinct; failed POST remains charged, polling is free', async () => {
  const f = fixture(); const q = f.quota();
  const first = await q.reserve(1); await q.markAttempted(first); await q.confirm(first);
  const second = await q.reserve(1); await q.markAttempted(second);
  const daily = (await q.summary(1)).find(x => x.scope === 'user');
  assert.deepEqual([daily.reserved, daily.attempted, daily.confirmed], [2, 2, 1]);
  await assert.rejects(q.reserve(1), error => error.code === 'quota_limit');
  assert.equal(Object.keys(f.snapshot().jobs).length, 2);
});

test('provider POST is never sent when reservation or accounting fails', async () => {
  const settings = { enabled: true, provider: 'onlinecompiler', maxConcurrent: 3, maxSourceBytes: 65536, maxInputBytes: 16384, maxPolls: 1 };
  let posts = 0;
  const client = { cppLanguage: async () => ({ id: 105 }), createSubmission: async () => { posts++; return 'test-token'; }, getSubmission: async () => ({ statusId: 3, stdout: '0 1' }) };
  const args = { userId: 1, problemId: 1, slug: 'two-sum', source: 'class Solution { public: vector<int> twoSum(vector<int>& nums,int target){ return {0,1}; }};', input: '2 7 11 15\n9', expectedOutput: '0 1' };
  await assert.rejects(createExecutionService(settings, client, undefined, { reserve: async () => { throw Object.assign(new Error(), { code: 'quota_limit' }); } }).execute(args));
  await assert.rejects(createExecutionService(settings, client, undefined, { reserve: async () => 'id', markAttempted: async () => { throw Object.assign(new Error(), { code: 'quota_unavailable' }); } }).execute(args));
  assert.equal(posts, 0);
});

test('duplicate in-flight work shares one job per user; different users are charged separately', async () => {
  const f = fixture(); const q = f.quota();
  let release; const gate = new Promise(resolve => { release = resolve; });
  let posts = 0;
  const client = { cppLanguage: async () => ({ id: 105 }), createSubmission: async () => { posts++; await gate; return 'token'; }, getSubmission: async () => ({ statusId: 3, stdout: '0 1', executionTimeSeconds: 0.01 }) };
  const settings = { enabled: true, provider: 'onlinecompiler', maxConcurrent: 3, maxSourceBytes: 65536, maxInputBytes: 16384, maxPolls: 1 };
  const service = createExecutionService(settings, client, undefined, q);
  const args = { userId: 1, problemId: 1, slug: 'two-sum', source: 'class Solution { public: vector<int> twoSum(vector<int>& nums,int target){ return {0,1}; }};', input: '2 7 11 15\n9', expectedOutput: '0 1' };
  const jobs = [service.execute(args), service.execute(args), service.execute({ ...args, userId: 2 })];
  await new Promise(resolve => setImmediate(resolve)); release();
  await Promise.all(jobs);
  assert.equal(posts, 2);
  assert.equal((await q.summary(1)).find(x => x.kind === 'minute').confirmed, 2);
  assert.equal((await q.summary(1)).find(x => x.scope === 'user').confirmed, 1);
});

test('uncertain provider creation failure remains attempted and is not retried', async () => {
  const f = fixture(); const q = f.quota(); let posts = 0;
  const client = { cppLanguage: async () => ({ id: 105 }), createSubmission: async () => { posts++; throw Error('timeout'); } };
  const settings = { enabled: true, provider: 'onlinecompiler', maxConcurrent: 3, maxSourceBytes: 65536, maxInputBytes: 16384, maxPolls: 1 };
  const args = { userId: 1, problemId: 1, slug: 'two-sum', source: 'class Solution { public: vector<int> twoSum(vector<int>& nums,int target){ return {0,1}; }};', input: '2 7 11 15\n9', expectedOutput: '0 1' };
  await assert.rejects(createExecutionService(settings, client, undefined, q).execute(args));
  assert.equal(posts, 1);
  const daily = (await q.summary(1)).find(x => x.scope === 'user');
  assert.deepEqual([daily.reserved, daily.attempted, daily.confirmed], [1, 1, 0]);
});

test('database accounting outage fails closed', async () => {
  const q = createExecutionQuota({ query: async () => { throw Error('db down'); }, transaction: async () => { throw Error('db down'); }, limits: { minuteGlobal: 1, dailyGlobal: 1, monthlyGlobal: 1, dailyUser: 1 } });
  assert.equal(await q.ready(), false);
  await assert.rejects(q.reserve(1), error => error.code === 'quota_unavailable');
});
