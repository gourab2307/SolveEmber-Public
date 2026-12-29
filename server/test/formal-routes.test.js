import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createSession } from '../src/middleware/auth.js';
import { config } from '../src/config/env.js';
import { QuotaError } from '../src/judge/execution-quota.js';
const payload = { problem_id: 1, source_code: 'class Solution {};', idempotency_key: '123e4567-e89b-42d3-a456-426614174000' };
async function withServer(work, enabled = true, databaseReady = true, { provider, quota, existingId = null } = {}) {
  let submissions = 0;
  const formal = { ready: async () => databaseReady, existing: async () => existingId, submit: async () => { submissions++; return 42; }, detail: async (id, userId) => userId === 7 && id === 42 ? { submission_id: 42, user_id: 7, status: 'Accepted', results: [{ is_sample: 0, input_data: null, expected_output: null, actual_output: null }] } : null, history: async userId => userId === 7 ? [{ submission_id: 42 }] : [] };
  const server = createApp({ sessionVersionLookup: async () => 0,  submissions: { formal, settings: { enabled, provider, maxSourceBytes: 65536 }, execution: { execute: async () => ({}) }, quota } }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const session = `codebench_session=${createSession({ user_id: 7, session_version: 0 })}`;
  const call = async (path, options = {}) => { const response = await fetch(base + path, options); return { status: response.status, body: await response.json() }; };
  const post = async (body, cookie = session) => {
    const csrf = await fetch(base + '/api/auth/csrf', { headers: cookie ? { Cookie: cookie } : {} });
    const token = (await csrf.json()).data.csrfToken;
    const csrfCookie = csrf.headers.getSetCookie().find(x => x.startsWith('codebench_csrf=')).split(';')[0];
    return call('/api/submissions', { method: 'POST', headers: { Cookie: `${cookie}; ${csrfCookie}`, Origin: config.apiOrigin, 'X-CSRF-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  };
  try { await work({ call, post, session, get submissions() { return submissions; } }); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
test('formal endpoint requires session and CSRF, rejects client verdicts', async () => {
  await withServer(async client => {
    assert.equal((await client.post(payload, '')).status, 401);
    assert.equal((await client.call('/api/submissions', { method: 'POST', headers: { Cookie: client.session, Origin: config.apiOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })).status, 403);
    assert.equal((await client.post({ ...payload, verdict: 'Accepted' })).status, 400);
    assert.equal(client.submissions, 0);
  });
});
test('submit queues, status is owner scoped, history reads own records', async () => {
  await withServer(async client => {
    assert.deepEqual((await client.call('/api/submissions/submit-status', { headers: { Cookie: client.session } })).body.data, { available: true, database_ready: true, provider_ready: true });
    const submitted = await client.post(payload);
    assert.equal(submitted.status, 202); assert.equal(submitted.body.data.submission_id, 42);
    assert.equal((await client.call('/api/submissions/42', { headers: { Cookie: client.session } })).body.data.results[0].input_data, null);
    assert.equal((await client.call('/api/submissions/42')).status, 401);
    assert.equal((await client.call('/api/submissions/my-history', { headers: { Cookie: client.session } })).body.count, 1);
    assert.equal(client.submissions, 1);
  });
});
test('disabled provider keeps Submit unavailable', async () => {
  await withServer(async client => { assert.deepEqual((await client.call('/api/submissions/submit-status', { headers: { Cookie: client.session } })).body.data, { available: false, database_ready: true, provider_ready: false }); assert.equal((await client.post(payload)).status, 503); }, false);
});
test('incomplete migration is reported separately from provider readiness', async () => {
  await withServer(async client => {
    assert.deepEqual((await client.call('/api/submissions/submit-status', { headers: { Cookie: client.session } })).body.data, { available: false, database_ready: false, provider_ready: true });
    assert.equal((await client.post(payload)).status, 503);
  }, true, false);
});
test('Submit quota exhaustion does not queue or change progress; idempotent duplicate stays accessible', async () => {
  const quota = { ready: async () => true, check: async () => { throw new QuotaError('quota_limit', '2027-01-01T00:00:00.000Z'); } };
  await withServer(async client => {
    assert.equal((await client.post(payload)).status, 429);
    assert.equal(client.submissions, 0);
  }, true, true, { provider: 'onlinecompiler', quota });
  await withServer(async client => {
    const response = await client.post(payload);
    assert.equal(response.status, 202);
    assert.equal(response.body.data.submission_id, 42);
    assert.equal(client.submissions, 0);
  }, true, true, { provider: 'onlinecompiler', quota, existingId: 42 });
});
test('missing quota migration keeps execution unavailable', async () => {
  const quota = { ready: async () => false, check: async () => { throw new QuotaError('quota_unavailable'); } };
  await withServer(async client => {
    assert.equal((await client.call('/api/submissions/submit-status', { headers: { Cookie: client.session } })).body.data.available, false);
    assert.equal((await client.post(payload)).status, 503);
    assert.equal(client.submissions, 0);
  }, true, true, { provider: 'onlinecompiler', quota });
});
