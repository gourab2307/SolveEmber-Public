import test from 'node:test';
import assert from 'node:assert/strict';
import { createFormalSubmissionService } from '../src/services/formal-submission-service.js';

test('submission history uses a validated TiDB-compatible limit', async () => {
  const calls = [];
  const service = createFormalSubmissionService({ autoRecover: false, query: async (sql, params) => {
    calls.push({ sql, params });
    return [[]];
  } });
  assert.deepEqual(await service.history(7, 20), []);
  assert.match(calls[0].sql, /LIMIT 20$/);
  assert.deepEqual(calls[0].params, [7]);
  await assert.rejects(service.history(7, '20'), /Invalid history limit/);
});
import { JudgeProviderError } from '../src/judge/judge0-client.js';

const cases = [{ test_case_id: 1, input_data: '2 7\n9', expected_output: '0 1', is_sample: 1 }, { test_case_id: 2, input_data: '3 2 4\n6', expected_output: '1 2', is_sample: 0 }];
const request = { userId: 7, problemId: 1, source: 'class Solution {};', key: '123e4567-e89b-42d3-a456-426614174000' };
function fixture(verdicts = ['Accepted', 'Accepted'], failProgress = false, paused = false, schema = {}, testCases = cases) {
  let state = { submissions: [], results: [], audit: [], progress: [] };
  let calls = 0, id = 0;
  const inputs = [];
  let serial = Promise.resolve();
  const run = snapshot => async (sql, params = []) => {
    if (sql.includes('information_schema.COLUMNS')) return [(schema.columns ?? ['idempotency_key', 'source_sha256', 'evaluation_started_at', 'evaluation_finished_at']).map(COLUMN_NAME => ({ COLUMN_NAME }))];
    if (sql.includes('information_schema.STATISTICS')) return [schema.indexes ?? [
      { INDEX_NAME: 'uq_submission_user_key', NON_UNIQUE: 0, SEQ_IN_INDEX: 1, COLUMN_NAME: 'user_id' },
      { INDEX_NAME: 'uq_submission_user_key', NON_UNIQUE: 0, SEQ_IN_INDEX: 2, COLUMN_NAME: 'idempotency_key' },
      { INDEX_NAME: 'idx_submission_stale', NON_UNIQUE: 1, SEQ_IN_INDEX: 1, COLUMN_NAME: 'status' },
      { INDEX_NAME: 'idx_submission_stale', NON_UNIQUE: 1, SEQ_IN_INDEX: 2, COLUMN_NAME: 'evaluation_started_at' }
    ]];
    if (sql.startsWith('SELECT submission_id, problem_id')) return [snapshot.submissions.filter(x => x.user_id === params[0] && x.idempotency_key === params[1])];
    if (sql.startsWith('SELECT problem_id, slug')) return [[{ problem_id: 1, slug: 'two-sum' }]];
    if (sql.startsWith('SELECT COUNT(*) AS count FROM test_cases')) return [[{ count: testCases.length }]];
    if (sql.startsWith('SELECT test_case_id, input_data')) return [testCases];
    if (sql.startsWith('INSERT INTO submissions')) {
      if (snapshot.submissions.some(x => x.user_id === params[0] && x.idempotency_key === params[4])) throw Object.assign(Error('duplicate'), { code: 'ER_DUP_ENTRY' });
      assert.match(sql, /language, status, total_test_cases\) VALUES \(\?, \?, \?, \?, \?, 'cpp', 'Pending', \?\)/);
      snapshot.submissions.push({ submission_id: ++id, user_id: params[0], problem_id: params[1], source_sha256: params[3], idempotency_key: params[4], language: 'cpp', status: 'Pending', submitted_at: new Date().toISOString() }); return [{ insertId: id }];
    }
    if (sql.startsWith('UPDATE submissions SET status = ?, evaluation_started_at')) {
      const row = snapshot.submissions.find(x => x.submission_id === params[3] && x.status === params[4]);
      if (!row) return [{ affectedRows: 0 }]; row.status = params[0]; if (params[0] === 'Running') row.evaluation_started_at = new Date().toISOString(); return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('UPDATE submissions SET status = ?, execution_time_ms')) {
      const row = snapshot.submissions.find(x => x.submission_id === params[5] && x.status === 'Running');
      if (!row) return [{ affectedRows: 0 }]; Object.assign(row, { status: params[0], execution_time_ms: params[1], memory_usage_kb: params[2], passed_test_cases: params[3], total_test_cases: params[4] }); return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('INSERT INTO submission_audit')) { snapshot.audit.push({ id: params[0], from: params.length === 2 ? null : params[1], to: params.at(-1) }); return [{}]; }
    if (sql.startsWith('INSERT INTO submission_results')) { snapshot.results.push({ id: params[0], testId: params[1], output: params[2], passed: params[3] }); return [{}]; }
    if (sql.startsWith('INSERT INTO user_progress')) {
      if (failProgress) throw Error('rollback');
      let progress = snapshot.progress.find(x => x.user_id === params[0] && x.problem_id === params[1]);
      if (!progress) { progress = { user_id: params[0], problem_id: params[1], attempts: 0, solved: false, first: null }; snapshot.progress.push(progress); }
      progress.attempts++; if (params[2]) { progress.solved = true; progress.first ??= 'first'; } return [{}];
    }
    if (sql.startsWith('SELECT s.submission_id, s.user_id')) { assert.match(sql, /s\.evaluation_started_at/); return [snapshot.submissions.filter(x => x.submission_id === params[0] && x.user_id === params[1])]; }
    if (sql.startsWith('SELECT sr.test_case_id')) return [snapshot.results.filter(x => x.id === params[0]).map(x => { const sample = testCases.find(c => c.test_case_id === x.testId); return { test_case_id: x.testId, is_sample: sample.is_sample, input_data: sample.is_sample ? sample.input_data : null, expected_output: sample.is_sample ? sample.expected_output : null, actual_output: sample.is_sample ? x.output : null, error_message: null }; })];
    if (sql.startsWith('SELECT submission_id, status FROM submissions')) return [snapshot.submissions.filter(x => ['Pending', 'Running'].includes(x.status) && Date.now() - new Date(x.status === 'Running' ? x.evaluation_started_at : x.submitted_at).getTime() > 300000).map(x => ({ submission_id: x.submission_id, status: x.status }))];
    if (sql.startsWith('SELECT s.submission_id, s.problem_id')) return [snapshot.submissions.filter(x => x.user_id === params[0])];
    throw Error(`Unexpected SQL: ${sql}`);
  };
  const transaction = work => { const current = serial.then(async () => { const copy = structuredClone(state); const result = await work({ execute: run(copy) }); state = copy; return result; }); serial = current.catch(() => {}); return current; };
  const execution = { execute: async args => { inputs.push(args.input); const verdict = verdicts[Math.min(calls++, verdicts.length - 1)]; if (verdict === 'provider') throw new JudgeProviderError('unavailable', 'provider down', 502); return { verdict, stdout: verdict === 'Accepted' ? '0 1' : 'bad', executionTimeSeconds: 0.01, memoryKb: 1000, compilerOutput: verdict === 'Compilation Error' ? 'compile error' : null }; } };
  const service = createFormalSubmissionService({ query: (...args) => run(state)(...args), transaction, execution, schedule: task => { if (!paused) task(); } });
  async function settled(submissionId) { for (let i = 0; i < 100; i++) { const row = state.submissions.find(x => x.submission_id === submissionId); if (row && !['Pending', 'Running'].includes(row.status)) return row; await new Promise(resolve => setTimeout(resolve, 2)); } throw Error('not settled'); }
  const restart = () => createFormalSubmissionService({ query: (...args) => run(state)(...args), transaction, execution, schedule: task => task() });
  return { service, restart, settled, get state() { return state; }, get calls() { return calls; }, inputs };
}
test('accepted finalization, duplicate prevention, first solve and hidden protection', async () => {
  const h = fixture(); const id = await h.service.submit(request); assert.equal((await h.settled(id)).status, 'Accepted');
  assert.equal(h.state.submissions[0].language, 'cpp');
  assert.equal(h.state.progress[0].attempts, 1); assert.equal(h.state.results[1].output, null);
  assert.deepEqual(h.state.audit.map(x => x.to), ['Pending', 'Running', 'Accepted']);
  const detail = await h.service.detail(id, 7); assert.equal(detail.results[1].input_data, null); assert.equal(detail.results[1].actual_output, null);
  assert.equal(await h.service.detail(id, 8), null);
  assert.equal(await h.service.submit(request), id); assert.equal(h.state.progress[0].attempts, 1);
  const second = await h.service.submit({ ...request, key: '123e4567-e89b-42d3-a456-426614174001' }); await h.settled(second);
  assert.equal(h.state.progress[0].attempts, 2); assert.equal(h.state.progress[0].first, 'first');
});
test('partial wrong answer and compilation, runtime and time precedence', async () => {
  const wrong = fixture(['Accepted', 'Wrong Answer']); assert.equal((await wrong.settled(await wrong.service.submit(request))).status, 'Wrong Answer'); assert.equal(wrong.state.progress[0].solved, false);
  for (const verdict of ['Compilation Error', 'Runtime Error', 'Time Limit Exceeded', 'Memory Limit Exceeded']) { const h = fixture([verdict]); assert.equal((await h.settled(await h.service.submit(request))).status, verdict); assert.equal(h.calls, 1); }
});
test('provider failure and rollback do not count attempts', async () => {
  for (const h of [fixture(['provider']), fixture(['Accepted'], true)]) { const id = await h.service.submit(request); assert.equal((await h.settled(id)).status, 'Internal Error'); assert.equal(h.state.progress.length, 0); assert.equal(h.state.results.length, 0); assert.equal((await h.service.detail(id, 7)).failed_test_cases, null); }
});
test('first failure skips all remaining cases; middle failure reports executed and skipped precisely', async () => {
  const suite = [40, 20, 5, 30, 2, 8, 4].map(id => ({ test_case_id: id, input_data: String(id), expected_output: '0 1', is_sample: [40, 5].includes(id) ? 1 : 0 }));
  const first = fixture(['Wrong Answer'], false, false, {}, suite);
  const firstId = await first.service.submit(request); await first.settled(firstId);
  assert.equal(first.calls, 1); assert.deepEqual(first.inputs, ['5']);
  const firstDetail = await first.service.detail(firstId, 7);
  assert.deepEqual([firstDetail.total_test_cases, firstDetail.executed_test_cases, firstDetail.passed_test_cases, firstDetail.failed_test_cases, firstDetail.skipped_test_cases], [7, 1, 0, 1, 6]);
  const middle = fixture(['Accepted', 'Accepted', 'Accepted', 'Wrong Answer'], false, false, {}, suite);
  const middleId = await middle.service.submit(request); await middle.settled(middleId);
  assert.deepEqual(middle.inputs, ['5', '40', '2', '4']);
  const middleDetail = await middle.service.detail(middleId, 7);
  assert.deepEqual([middleDetail.total_test_cases, middleDetail.executed_test_cases, middleDetail.passed_test_cases, middleDetail.failed_test_cases, middleDetail.skipped_test_cases], [7, 4, 3, 1, 3]);
  assert.equal(middle.state.results.length, 4); assert.equal(middle.state.progress[0].attempts, 1);
  assert.equal(middleDetail.results.find(item => item.test_case_id === 2).input_data, null);
});
test('all accepted cases execute once and leave no skipped cases', async () => {
  const suite = Array.from({ length: 5 }, (_, index) => ({ test_case_id: index + 1, input_data: String(index + 1), expected_output: '0 1', is_sample: index === 0 ? 1 : 0 }));
  const h = fixture(['Accepted'], false, false, {}, suite); const id = await h.service.submit(request); await h.settled(id);
  const detail = await h.service.detail(id, 7);
  assert.equal(h.calls, 5); assert.deepEqual([detail.total_test_cases, detail.executed_test_cases, detail.passed_test_cases, detail.failed_test_cases, detail.skipped_test_cases], [5, 5, 5, 0, 0]);
});
test('idempotency key rejects changed source', async () => { const h = fixture(); await h.service.submit(request); await assert.rejects(h.service.submit({ ...request, source: 'changed' }), { code: 'conflict' }); });
test('concurrent duplicate requests resolve to one submission', async () => {
  const h = fixture(); const ids = await Promise.all([h.service.submit(request), h.service.submit(request)]);
  assert.equal(ids[0], ids[1]); await h.settled(ids[0]); assert.equal(h.state.submissions.length, 1); assert.equal(h.state.progress[0].attempts, 1);
});
test('stale interrupted submission is marked Internal Error and excluded from progress', async () => {
  const h = fixture(['Accepted'], false, true); const id = await h.service.submit(request);
  assert.equal(h.state.submissions[0].status, 'Pending');
  h.state.submissions[0].submitted_at = new Date(Date.now() - 360000).toISOString();
  await h.restart().recoverStale();
  assert.equal(h.state.submissions[0].status, 'Internal Error'); assert.equal(h.state.progress.length, 0);
  assert.deepEqual(h.state.audit.map(x => x.to), ['Pending', 'Internal Error']);
  assert.equal(id, h.state.submissions[0].submission_id);
});
test('readiness requires every column and both indexes with correct order and uniqueness', async () => {
  const complete = fixture(); assert.equal(await complete.service.ready(), true);
  const columns = ['idempotency_key', 'source_sha256', 'evaluation_started_at', 'evaluation_finished_at'];
  for (const missing of columns) assert.equal(await fixture([], false, true, { columns: columns.filter(name => name !== missing) }).service.ready(), false);
  const indexes = [
    { INDEX_NAME: 'uq_submission_user_key', NON_UNIQUE: 0, SEQ_IN_INDEX: 1, COLUMN_NAME: 'user_id' },
    { INDEX_NAME: 'uq_submission_user_key', NON_UNIQUE: 0, SEQ_IN_INDEX: 2, COLUMN_NAME: 'idempotency_key' },
    { INDEX_NAME: 'idx_submission_stale', NON_UNIQUE: 1, SEQ_IN_INDEX: 1, COLUMN_NAME: 'status' },
    { INDEX_NAME: 'idx_submission_stale', NON_UNIQUE: 1, SEQ_IN_INDEX: 2, COLUMN_NAME: 'evaluation_started_at' }
  ];
  for (const name of ['uq_submission_user_key', 'idx_submission_stale']) assert.equal(await fixture([], false, true, { indexes: indexes.filter(row => row.INDEX_NAME !== name) }).service.ready(), false);
  assert.equal(await fixture([], false, true, { indexes: indexes.map(row => row.INDEX_NAME === 'uq_submission_user_key' ? { ...row, NON_UNIQUE: 1 } : row) }).service.ready(), false);
  assert.equal(await fixture([], false, true, { indexes: indexes.map(row => row.INDEX_NAME === 'idx_submission_stale' ? { ...row, NON_UNIQUE: 0 } : row) }).service.ready(), false);
  assert.equal(await fixture([], false, true, { indexes: indexes.map(row => row.INDEX_NAME === 'idx_submission_stale' ? { ...row, SEQ_IN_INDEX: 3 - row.SEQ_IN_INDEX } : row) }).service.ready(), false);
});
test('Running recovery uses evaluation start; Pending recovery uses submission time', async () => {
  const old = new Date(Date.now() - 360000).toISOString();
  const running = fixture([], false, true); const runningId = await running.service.submit(request);
  running.state.submissions[0].status = 'Running'; running.state.submissions[0].submitted_at = old;
  running.state.submissions[0].evaluation_started_at = new Date().toISOString();
  assert.equal((await running.restart().detail(runningId, 7)).status, 'Running');
  running.state.submissions[0].evaluation_started_at = old;
  assert.equal((await running.restart().detail(runningId, 7)).status, 'Internal Error');
  const pending = fixture([], false, true); const pendingId = await pending.service.submit(request);
  pending.state.submissions[0].submitted_at = old;
  assert.equal((await pending.restart().detail(pendingId, 7)).status, 'Internal Error');
});
test('stale recovery leaves finalized submissions and progress untouched', async () => {
  const h = fixture(); const id = await h.service.submit(request); await h.settled(id);
  const before = structuredClone(h.state);
  await h.restart().recoverStale(); await h.restart().detail(id, 7);
  assert.deepEqual(h.state, before);
});
test('failed submission after acceptance preserves solved state', async () => {
  const h = fixture(['Accepted', 'Accepted', 'Wrong Answer', 'Wrong Answer']);
  await h.settled(await h.service.submit(request));
  await h.settled(await h.service.submit({ ...request, key: '123e4567-e89b-42d3-a456-426614174002' }));
  assert.equal(h.state.progress[0].attempts, 2); assert.equal(h.state.progress[0].solved, true); assert.equal(h.state.progress[0].first, 'first');
});
