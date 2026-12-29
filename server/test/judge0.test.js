import test from 'node:test';
import assert from 'node:assert/strict';
import { readExecutionConfig, JudgeConfigError } from '../src/judge/execution-config.js';
import { createJudge0Client, JudgeProviderError } from '../src/judge/judge0-client.js';
import { createExecutionService } from '../src/judge/execution-service.js';
import { mapVerdict } from '../src/judge/verdict-mapper.js';
import { createProviderUsageCounters } from '../src/judge/provider-usage.js';
const env = { JUDGE0_ENABLED: 'true', JUDGE0_PROVIDER: 'self-hosted', JUDGE0_BASE_URL: 'http://127.0.0.1:2358' };
const settings = readExecutionConfig(env);
const reply = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), text: async () => JSON.stringify(body) });
const token = 'a1234567-1234-1234-1234-123456789012';
const base = { userId: 7, problemId: 1, slug: 'two-sum', source: 'class Solution { public: vector<int> twoSum(vector<int>& nums,int target){ return {0,1}; }};', input: '2 7 11 15\n9', expectedOutput: '0 1' };
const mockedQuota = { reserve: async () => 'test-reservation', markAttempted: async () => {}, confirm: async () => {} };
const encoded = value => Buffer.from(value).toString('base64');
const result = (id, stdout = '0 1') => ({ status: { id, description: '' }, stdout: encoded(stdout), stderr: null, compile_output: null, message: null, time: '0.01', memory: 1024 });
function mockClient(sequence, status = 200) {
  const calls = [];
  const client = createJudge0Client(settings, async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/languages')) return reply([{ id: 54, name: 'C++ (GCC 9.2.0)' }, { id: 99, name: 'C++17 (GCC 12)' }]);
    if (options.method === 'POST') return reply(status === 200 ? { token } : {}, status === 200 ? 201 : status);
    return reply(sequence.shift() ?? result(3));
  });
  return { client, calls };
}
test('missing configuration is safe and provider settings are validated', () => {
  assert.deepEqual(readExecutionConfig({}), { enabled: false });
  assert.throws(() => readExecutionConfig({ JUDGE0_ENABLED: 'true' }), JudgeConfigError);
  assert.throws(() => readExecutionConfig({ ...env, JUDGE0_BASE_URL: 'http://example.com' }), JudgeConfigError);
  assert.throws(() => readExecutionConfig({ ...env, JUDGE0_PROVIDER: 'rapidapi' }), JudgeConfigError);
});
test('preview is pinned to the official origin, development only and credential free', async () => {
  const preview = readExecutionConfig({ ...env, NODE_ENV: 'development', JUDGE0_PROVIDER: 'preview', JUDGE0_BASE_URL: 'https://ce.judge0.com', JUDGE0_API_KEY: 'unused', JUDGE0_AUTH_TOKEN: 'unused', JUDGE0_CPP_LANGUAGE_ID: '105' });
  assert.equal(preview.apiKey, '');
  assert.equal(preview.authToken, '');
  assert.equal(preview.languageId, 105);
  assert.throws(() => readExecutionConfig({ ...env, NODE_ENV: 'production', JUDGE0_PROVIDER: 'preview', JUDGE0_BASE_URL: 'https://ce.judge0.com' }), JudgeConfigError);
  assert.throws(() => readExecutionConfig({ ...env, JUDGE0_PROVIDER: 'preview', JUDGE0_BASE_URL: 'https://example.com' }), JudgeConfigError);
  let headers;
  const client = createJudge0Client(preview, async (_url, options) => { headers = options.headers; return reply([{ id: 105, name: 'C++ (GCC 14.1.0)' }]); });
  assert.equal((await client.cppLanguage()).id, 105);
  assert.equal('X-Auth-Token' in headers, false);
  assert.equal('X-RapidAPI-Key' in headers, false);
});
test('OnlineCompiler requires a key and its exact HTTPS endpoint', () => {
  const online = { ...env, JUDGE0_PROVIDER: 'onlinecompiler', JUDGE0_BASE_URL: 'https://api.onlinecompiler.io/api/judge0' };
  assert.throws(() => readExecutionConfig(online), JudgeConfigError);
  assert.throws(() => readExecutionConfig({ ...online, JUDGE0_AUTH_TOKEN: '  ' }), JudgeConfigError);
  assert.throws(() => readExecutionConfig({ ...online, JUDGE0_AUTH_TOKEN: 'test-key', JUDGE0_BASE_URL: 'https://api.onlinecompiler.io' }), JudgeConfigError);
  assert.throws(() => readExecutionConfig({ ...online, JUDGE0_AUTH_TOKEN: 'test-key', JUDGE0_BASE_URL: 'https://example.com/api/judge0' }), JudgeConfigError);
  const config = readExecutionConfig({ ...online, JUDGE0_AUTH_TOKEN: 'test-key' });
  assert.equal(config.baseUrl, online.JUDGE0_BASE_URL);
  assert.equal(config.authToken, 'test-key');
  assert.equal(config.apiKey, '');
});
test('OnlineCompiler uses token authentication, asynchronous Base64 and supported fields', async () => {
  const config = readExecutionConfig({ ...env, JUDGE0_PROVIDER: 'onlinecompiler', JUDGE0_BASE_URL: 'https://api.onlinecompiler.io/api/judge0', JUDGE0_AUTH_TOKEN: 'test-key' });
  const calls = [];
  const client = createJudge0Client(config, async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/languages')) return reply([{ id: 105, name: 'C++ (GCC 15)' }]);
    if (options.method === 'POST') return reply({ token }, 201);
    return reply(result(3));
  });
  const output = await createExecutionService(config, client, async () => {}, mockedQuota).execute(base);
  assert.equal(output.verdict, 'Accepted');
  assert.equal(output.stdout, '0 1');
  const post = calls.find(call => call.options.method === 'POST');
  assert.equal(post.url, 'https://api.onlinecompiler.io/api/judge0/submissions?base64_encoded=true&wait=false');
  assert.equal(post.options.headers['X-Auth-Token'], 'test-key');
  assert.equal('X-RapidAPI-Key' in post.options.headers, false);
  const body = JSON.parse(post.options.body);
  assert.equal(body.language_id, 105);
  assert.equal(body.stdin, encoded(base.input));
  assert.equal('compiler_options' in body, false);
  assert.equal('enable_network' in body, false);
  assert.equal(calls.at(-1).url, `https://api.onlinecompiler.io/api/judge0/submissions/${token}?base64_encoded=true&fields=stdout,stderr,compile_output,message,status,time,memory`);
});
test('OnlineCompiler compilation errors, invalid keys, limits and outages are classified', async () => {
  const config = readExecutionConfig({ ...env, JUDGE0_PROVIDER: 'onlinecompiler', JUDGE0_BASE_URL: 'https://api.onlinecompiler.io/api/judge0', JUDGE0_AUTH_TOKEN: 'test-key' });
  const clientFor = (submission, status = 201, headers = {}) => createJudge0Client(config, async (url, options) => {
    if (url.endsWith('/languages')) return reply([{ id: 105, name: 'C++ (GCC 15)' }]);
    if (options.method === 'POST') return { ...reply(status === 201 ? { token } : { error: 'unavailable' }, status), headers: new Headers(headers) };
    return reply(submission);
  });
  const compile = { ...result(6, ''), compile_output: encoded('compile error') };
  assert.equal((await createExecutionService(config, clientFor(compile), undefined, mockedQuota).execute(base)).verdict, 'Compilation Error');
  for (const [status, code] of [[401, 'credentials'], [429, 'rate_limit'], [503, 'unavailable']]) {
    await assert.rejects(createExecutionService(config, clientFor(null, status, { 'Retry-After': '30' }), undefined, mockedQuota).execute(base), error => error.code === code && error.httpStatus === status && (status === 401 || error.retryAfter === '30'));
  }
});
test('language discovery, Base64, limits and polling lead to accepted or wrong answer', async () => {
  const { client, calls } = mockClient([result(1), result(2), result(3)]);
  const service = createExecutionService(settings, client, async () => {});
  const accepted = await service.execute(base);
  assert.equal(accepted.verdict, 'Accepted');
  assert.equal(accepted.stdout, '0 1');
  assert.equal(accepted.executionTimeSeconds, 0.01);
  assert.equal(accepted.memoryKb, 1024);
  const posted = JSON.parse(calls.find(call => call.options.method === 'POST').options.body);
  assert.equal(posted.language_id, 99);
  assert.equal(posted.stdin, encoded(base.input));
  assert.equal(posted.enable_network, false);
  assert.equal(posted.cpu_time_limit, 2);
  assert.equal(posted.memory_limit, 131072);
  assert.equal(posted.compiler_options, '-std=c++17');
  assert.equal('expected_output' in posted, false);
  const wrong = createExecutionService(settings, mockClient([result(3, '0 2')]).client, async () => {});
  assert.equal((await wrong.execute(base)).verdict, 'Wrong Answer');
  const custom = createExecutionService(settings, mockClient([result(3, '0 1')]).client, async () => {});
  assert.equal((await custom.execute({ ...base, expectedOutput: null })).verdict, 'Completed');
});
test('verdicts distinguish compiler, runtime, time, memory and internal failures', () => {
  const context = base;
  for (const [id, verdict] of [[5,'Time Limit Exceeded'],[6,'Compilation Error'],[7,'Runtime Error'],[13,'Internal Error']]) assert.equal(mapVerdict({ statusId: id }, context).verdict, verdict);
  assert.equal(mapVerdict({ statusId: 12, description: 'Memory Limit Exceeded' }, context).verdict, 'Memory Limit Exceeded');
  assert.equal(mapVerdict({ statusId: 1 }, context).verdict, 'Pending');
  assert.equal(mapVerdict({ statusId: 2 }, context).verdict, 'Running');
});
test('provider errors, malformed responses and output limits fail closed', async () => {
  for (const [status, code] of [[401, 'credentials'], [429, 'rate_limit'], [503, 'unavailable']]) {
    const { client } = mockClient([], status);
    await assert.rejects(createExecutionService(settings, client).execute(base), error => error.code === code);
  }
  const bad = createJudge0Client(settings, async () => reply({ status: {} }));
  await assert.rejects(bad.getSubmission(token), error => error.code === 'malformed');
  const tooLarge = createJudge0Client({ ...settings, maxOutputBytes: 2 }, async () => reply(result(3, 'hello')));
  await assert.rejects(tooLarge.getSubmission(token), error => error.code === 'output_limit');
  const offline = createJudge0Client(settings, async () => { throw Error('offline'); });
  await assert.rejects(offline.languages(), error => error.code === 'unavailable');
  const invalid = createJudge0Client(settings, async () => reply({}, 422));
  await assert.rejects(invalid.languages(), error => error.code === 'invalid_request' && error.httpStatus === 422);
});
test('poll limit, concurrency and duplicate creation are bounded', async () => {
  const limited = { ...settings, maxPolls: 2 };
  const { client } = mockClient([result(1), result(2)]);
  await assert.rejects(createExecutionService(limited, client, async () => {}).execute(base), error => error.code === 'poll_limit');
  let release;
  const held = new Promise(resolve => { release = resolve; });
  let created = 0;
  const stub = { cppLanguage: async () => ({ id: 99 }), createSubmission: async () => { created += 1; await held; return token; }, getSubmission: async () => ({ statusId: 3, stdout: '0 1' }) };
  const service = createExecutionService({ ...settings, maxConcurrent: 1 }, stub);
  const first = service.execute(base), duplicate = service.execute(base);
  await assert.rejects(service.execute({ ...base, input: '3 3\n6' }), error => error.code === 'busy');
  release();
  assert.equal((await first).verdict, 'Accepted');
  assert.equal((await duplicate).verdict, 'Accepted');
  assert.equal(created, 1);
});
test('uncertain submission creation is never retried', async () => {
  let posts = 0;
  const client = createJudge0Client(settings, async (url) => {
    if (url.endsWith('/languages')) return reply([{ id: 99, name: 'C++17 (GCC 12)' }]);
    posts += 1; throw Error('connection lost');
  });
  await assert.rejects(createExecutionService(settings, client).execute(base), error => error.code === 'unavailable');
  assert.equal(posts, 1);
});
test('process-local usage counters track creations and polls without sensitive payloads', async () => {
  const usage = createProviderUsageCounters();
  const client = createJudge0Client(settings, async (_url, options) => options.method === 'POST' ? reply({ token }, 201) : reply(result(3)), usage);
  assert.equal(await client.createSubmission({ source: 'trusted fixture', input: 'private input', languageId: 99 }), token);
  await client.getSubmission(token); await client.getSubmission(token);
  assert.deepEqual(usage.snapshot(), { submission_create_attempts: 1, submission_jobs_created: 1, polling_requests: 2 });
  assert.doesNotMatch(JSON.stringify(usage.snapshot()), /trusted fixture|private input|test-key/);
  const rejected = createJudge0Client(settings, async () => reply({}, 503), usage);
  await assert.rejects(rejected.createSubmission({ source: 'trusted fixture', input: 'private input', languageId: 99 }));
  assert.deepEqual(usage.snapshot(), { submission_create_attempts: 2, submission_jobs_created: 1, polling_requests: 2 });
});
test('request timeout, malformed Base64 and oversized source are rejected', async () => {
  const timeoutClient = createJudge0Client({ ...settings, requestTimeoutMs: 10 }, async (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })));
  await assert.rejects(timeoutClient.languages(), error => error.code === 'unavailable');
  const malformed = createJudge0Client(settings, async () => reply({ ...result(3), stdout: '***' }));
  await assert.rejects(malformed.getSubmission(token), error => error.code === 'malformed');
  const { client } = mockClient([]);
  await assert.rejects(createExecutionService(settings, client).execute({ ...base, source: 'x'.repeat(settings.maxSourceBytes + 1) }), error => error.code === 'source_limit');
});
