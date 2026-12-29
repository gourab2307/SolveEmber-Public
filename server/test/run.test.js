import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createSession } from '../src/middleware/auth.js';
import { config } from '../src/config/env.js';
import { JudgeProviderError } from '../src/judge/judge0-client.js';
import { QuotaError } from '../src/judge/execution-quota.js';

const settings = { enabled: true, maxSourceBytes: 65536, maxInputBytes: 16384 };
const source = 'class Solution { public: vector<int> twoSum(vector<int>& nums, int target) { return {0,1}; } };';
const samples = [
  { test_case_id: 1, input_data: '2 7 11 15\n9', expected_output: '0 1' },
  { test_case_id: 2, input_data: '3 2 4\n6', expected_output: '1 2' },
];
async function withRun({ execution = { execute: async () => ({ verdict: 'Accepted', stdout: '0 1', executionTimeSeconds: 0.01, memoryKb: 1000 }) }, enabled = true, problem = { problem_id: 1, slug: 'two-sum' }, quota, provider } = {}, work) {
  const queries = [];
  const query = async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('FROM problems')) return [[problem]];
    if (sql.includes('FROM test_cases')) return [samples];
    throw Error('Unexpected query');
  };
  const server = createApp({ sessionVersionLookup: async () => 0,  submissions: { query, execution, settings: { ...settings, enabled, provider }, quota } }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const session = `codebench_session=${createSession({ user_id: 7, session_version: 0 })}`;
  async function request(path, options = {}) {
    const response = await fetch(base + path, { ...options, headers: { Cookie: session, ...options.headers } });
    return { status: response.status, body: await response.json(), retryAfter: response.headers.get('retry-after') };
  }
  async function post(body, cookie = session) {
    const csrfResponse = await fetch(base + '/api/auth/csrf', { headers: { Cookie: cookie } });
    const csrf = await csrfResponse.json();
    const csrfCookie = csrfResponse.headers.getSetCookie().find(value => value.startsWith('codebench_csrf=')).split(';')[0];
    const response = await fetch(base + '/api/submissions/run', { method: 'POST', headers: { Cookie: `${cookie}; ${csrfCookie}`, Origin: config.apiOrigin,
      'X-CSRF-Token': csrf.data.csrfToken, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json(), retryAfter: response.headers.get('retry-after') };
  }
  try { await work({ request, post, queries, base }); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const runBody = { problem_id: 1, source_code: source, mode: 'samples' };
test('Run reports quota reset without scheduling a provider job', async () => {
  let jobs = 0;
  const quota = { ready: async () => true, check: async () => { throw new QuotaError('quota_limit', '2027-01-01T00:00:00.000Z'); } };
  await withRun({ provider: 'onlinecompiler', quota, execution: { execute: async () => { jobs++; return {}; } } }, async ({ post }) => {
    const response = await post(runBody);
    assert.equal(response.status, 429);
    assert.match(response.body.error, /Execution limit reached/);
    assert.equal(response.body.retry_at, '2027-01-01T00:00:00.000Z');
  });
  assert.equal(jobs, 0);
});
test('sample run reads public cases and returns per-case results without writes or hidden data', async () => {
  const inputs = [];
  await withRun({ execution: { execute: async args => { inputs.push(args); return { verdict: args.expectedOutput === '0 1' ? 'Accepted' : 'Wrong Answer', stdout: '0 1', executionTimeSeconds: 0.01, memoryKb: 1000 }; } } }, async ({ post, queries }) => {
    const result = await post(runBody);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data.results.map(item => item.verdict), ['Accepted', 'Wrong Answer']);
    assert.equal(result.body.data.results[0].actual_output, '0 1');
    assert.equal(result.body.data.results[0].expected_output, '0 1');
    assert.equal(result.body.data.results[0].display_input, 'nums = [2, 7, 11, 15]\ntarget = 9');
    assert.equal(result.body.data.results[0].display_expected_output, '[0, 1]');
    assert.equal(result.body.data.results[0].display_actual_output, '[0, 1]');
    assert.ok(queries.find(item => item.sql.includes('is_sample = 1')));
    assert.ok(queries.every(item => /^SELECT /.test(item.sql)));
    assert.ok(!JSON.stringify(result.body).includes('3 2 4'));
  });
  assert.equal(inputs.length, 2);
});
test('sample Run stops after compilation error and reports unexecuted samples', async () => {
  let jobs = 0;
  await withRun({ execution: { execute: async () => { jobs++; return { verdict: 'Compilation Error', compilerOutput: 'compile error' }; } } }, async ({ post }) => {
    const result = await post(runBody);
    assert.equal(result.status, 200);
    assert.equal(jobs, 1);
    assert.equal(result.body.data.total_test_cases, 2);
    assert.equal(result.body.data.executed_test_cases, 1);
    assert.equal(result.body.data.skipped_test_cases, 1);
    assert.equal(result.body.data.results.length, 1);
  });
});
test('custom input has no expected verdict and rejects invalid format', async () => {
  await withRun({ execution: { execute: async args => { assert.equal(args.expectedOutput, null); return { verdict: 'Completed', stdout: '1 0', executionTimeSeconds: 0.02, memoryKb: 900 }; } } }, async ({ post, queries }) => {
    const good = await post({ ...runBody, mode: 'custom', custom_input: '2 7\n9' });
    assert.equal(good.status, 200);
    assert.equal(good.body.data.results[0].verdict, 'Completed');
    assert.equal(good.body.data.results[0].expected_output, undefined);
    assert.equal(good.body.data.results[0].display_input, 'nums = [2, 7]\ntarget = 9');
    assert.equal(good.body.data.results[0].display_actual_output, '[1, 0]');
    assert.equal(queries.some(item => item.sql.includes('test_cases')), false);
    assert.equal((await post({ ...runBody, mode: 'custom', custom_input: 'bad input' })).status, 400);
  });
});
test('authentication, disabled execution and unsupported problems block Run', async () => {
  await withRun({}, async ({ request, post, base }) => {
    assert.equal((await request('/api/submissions/run-status')).body.data.available, true);
    const response = await fetch(base + '/api/submissions/run-status');
    assert.equal(response.status, 401);
    assert.equal((await post(runBody, '')).status, 401);
    assert.equal((await post({ ...runBody, source_code: 'x'.repeat(65537) })).status, 400);
  });
  await withRun({ enabled: false }, async ({ post, request }) => {
    assert.equal((await request('/api/submissions/run-status')).body.data.available, false);
    assert.equal((await post(runBody)).status, 503);
  });
  await withRun({ problem: { problem_id: 99, slug: 'other' } }, async ({ post }) => assert.equal((await post({ ...runBody, problem_id: 99 })).status, 404));
});
test('execution verdicts and provider failures are passed safely', async () => {
  for (const verdict of ['Compilation Error', 'Runtime Error', 'Time Limit Exceeded']) {
    await withRun({ execution: { execute: async () => ({ verdict, stdout: '', stderr: verdict === 'Runtime Error' ? 'runtime error' : null,
      compilerOutput: verdict === 'Compilation Error' ? 'compiler error' : null }) } }, async ({ post }) => {
      const result = await post({ ...runBody, mode: 'custom', custom_input: '2 7\n9' });
      assert.equal(result.status, 200);
      assert.equal(result.body.data.results[0].verdict, verdict);
    });
  }
  await withRun({ execution: { execute: async () => { throw new JudgeProviderError('unavailable', 'private provider detail', 502, '60'); } } }, async ({ post }) => {
    const result = await post(runBody);
    assert.equal(result.status, 503);
    assert.equal(result.retryAfter, '60');
    assert.doesNotMatch(JSON.stringify(result.body), /private provider detail|Wrong Answer/);
  });
  await withRun({ execution: { execute: async () => { throw new JudgeProviderError('poll_limit', 'processing timeout'); } } }, async ({ post }) => {
    const result = await post(runBody);
    assert.equal(result.status, 503);
    assert.doesNotMatch(JSON.stringify(result.body), /Wrong Answer/);
  });
});
test('concurrent duplicate Run is rejected', async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await withRun({ execution: { execute: async () => { await held; return { verdict: 'Completed', stdout: '0 1' }; } } }, async ({ post }) => {
    const first = post({ ...runBody, mode: 'custom', custom_input: '2 7\n9' });
    await new Promise(resolve => setTimeout(resolve, 20));
    const second = await post({ ...runBody, mode: 'custom', custom_input: '2 7\n9' });
    assert.equal(second.status, 409);
    release();
    assert.equal((await first).status, 200);
  });
});
test('rate limit blocks excess Run attempts', async () => {
  await withRun({}, async ({ post }) => {
    for (let count = 0; count < 10; count++) assert.equal((await post({ ...runBody, mode: 'custom', custom_input: 'bad' })).status, 400);
    assert.equal((await post(runBody)).status, 429);
  });
});
