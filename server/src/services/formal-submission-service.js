import { createHash } from 'node:crypto';
import { execute, withTransaction } from '../config/database.js';
import { getDriver } from '../judge/driver-registry.js';
import { displayInput, displayOutput } from '../judge/display-format.js';
import { createExecutionService } from '../judge/execution-service.js';

const finalStatuses = new Set(['Accepted', 'Wrong Answer', 'Compilation Error', 'Runtime Error', 'Time Limit Exceeded', 'Memory Limit Exceeded']);
const precedence = ['Compilation Error', 'Runtime Error', 'Time Limit Exceeded', 'Memory Limit Exceeded', 'Wrong Answer'];
const definitiveFailures = new Set(precedence);
const reportCounts = (submission, executed) => {
  if (!finalStatuses.has(submission.status)) return { executed_test_cases: null, failed_test_cases: null, skipped_test_cases: null };
  const passed = Number(submission.passed_test_cases ?? 0), total = Number(submission.total_test_cases ?? 0);
  return { executed_test_cases: executed, failed_test_cases: Math.max(0, executed - passed), skipped_test_cases: Math.max(0, total - executed) };
};
const staleMinutes = 5;
const sha = source => createHash('sha256').update(source).digest('hex');
export class SubmissionError extends Error { constructor(code, message) { super(message); this.code = code; } }

export function createFormalSubmissionService({ query = execute, transaction = withTransaction, execution = createExecutionService(), schedule = callback => setImmediate(callback), autoRecover = false } = {}) {
  const jobs = new Set();
  let admitting = 0;
  async function transition(id, from, to) {
    return transaction(async db => {
      const [update] = await db.execute('UPDATE submissions SET status = ?, evaluation_started_at = IF(? = \'Running\', NOW(), evaluation_started_at), evaluation_finished_at = IF(? = \'Internal Error\', NOW(), evaluation_finished_at) WHERE submission_id = ? AND status = ?', [to, to, to, id, from]);
      if (update.affectedRows === 1) await db.execute('INSERT INTO submission_audit (submission_id, old_status, new_status) VALUES (?, ?, ?)', [id, from, to]);
      return update.affectedRows === 1;
    });
  }
  async function markInternal(id, from = 'Running') { try { return await transition(id, from, 'Internal Error'); } catch { return false; /* A later status read can recover a stale job. */ } }
  async function finalize(id, userId, problemId, cases, outcomes) {
    const verdict = precedence.find(value => outcomes.some(item => item.result.verdict === value)) ?? 'Accepted';
    const passed = outcomes.filter(item => item.result.verdict === 'Accepted').length;
    const timeMs = outcomes.reduce((total, item) => total + Math.max(0, Number(item.result.executionTimeSeconds) || 0) * 1000, 0);
    const memoryKb = outcomes.reduce((maximum, item) => Math.max(maximum, Number(item.result.memoryKb) || 0), 0);
    await transaction(async db => {
      const [update] = await db.execute("UPDATE submissions SET status = ?, execution_time_ms = ?, memory_usage_kb = ?, passed_test_cases = ?, total_test_cases = ?, evaluation_finished_at = NOW() WHERE submission_id = ? AND status = 'Running'", [verdict, timeMs, memoryKb, passed, cases.length, id]);
      if (update.affectedRows !== 1) return;
      for (const { test, result } of outcomes) await db.execute('INSERT INTO submission_results (submission_id, test_case_id, actual_output, is_passed, execution_time_ms, memory_usage_kb, error_message) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, test.test_case_id, test.is_sample ? result.stdout ?? null : null, result.verdict === 'Accepted', Math.max(0, Number(result.executionTimeSeconds) || 0) * 1000, Number(result.memoryKb) || null, test.is_sample ? (result.compilerOutput || result.stderr || null) : null]);
      await db.execute('INSERT INTO submission_audit (submission_id, old_status, new_status) VALUES (?, ?, ?)', [id, 'Running', verdict]);
      await db.execute(`INSERT INTO user_progress (user_id, problem_id, attempts, solved, first_solved_at, last_attempt_at) VALUES (?, ?, 1, ?, IF(? = 1, NOW(), NULL), NOW()) ON DUPLICATE KEY UPDATE attempts = attempts + 1, solved = IF(solved = 1 OR VALUES(solved) = 1, 1, 0), first_solved_at = IF(first_solved_at IS NOT NULL, first_solved_at, IF(VALUES(solved) = 1, NOW(), NULL)), last_attempt_at = NOW()`, [userId, problemId, verdict === 'Accepted', verdict === 'Accepted']);
    });
  }
  async function evaluate(id, userId, problem, source, cases) {
    try {
      await transition(id, 'Pending', 'Running');
      const outcomes = [];
      for (const test of cases) {
        const result = await execution.execute({ userId, problemId: problem.problem_id, slug: problem.slug, source, input: test.input_data, expectedOutput: test.expected_output });
        if (!finalStatuses.has(result.verdict)) throw new SubmissionError('provider', 'Evaluation was interrupted');
        outcomes.push({ test, result });
        if (definitiveFailures.has(result.verdict)) break;
      }
      await finalize(id, userId, problem.problem_id, cases, outcomes);
    } catch { await markInternal(id); }
    finally { jobs.delete(id); }
  }
  async function existing({ userId, problemId, source, key }) {
    const hash = sha(source);
    const [rows] = await query('SELECT submission_id, problem_id, source_sha256 FROM submissions WHERE user_id = ? AND idempotency_key = ?', [userId, key]);
    if (rows[0]) {
      if (rows[0].problem_id !== problemId || rows[0].source_sha256 !== hash) throw new SubmissionError('conflict', 'Idempotency key already belongs to another submission');
      return rows[0].submission_id;
    }
    return null;
  }
  async function submit({ userId, problemId, source, key }) {
    const hash = sha(source);
    const existingId = await existing({ userId, problemId, source, key });
    if (existingId) return existingId;
    if (jobs.size + admitting >= 3) throw new SubmissionError('busy', 'Evaluation capacity reached');
    admitting += 1;
    try {
    const [problems] = await query('SELECT problem_id, slug FROM problems WHERE problem_id = ?', [problemId]);
    const problem = problems[0];
    if (!problem || !getDriver(problem.problem_id, problem.slug)) throw new SubmissionError('unsupported', 'Submit is unavailable for this problem');
    const [counts] = await query('SELECT COUNT(*) AS count FROM test_cases WHERE problem_id = ?', [problemId]);
    if (Number(counts[0]?.count) > 100) throw new SubmissionError('unsupported', 'This test suite exceeds the evaluation limit');
    const [cases] = await query('SELECT test_case_id, input_data, expected_output, is_sample FROM test_cases WHERE problem_id = ? ORDER BY is_sample DESC, test_case_id ASC LIMIT 100', [problemId]);
    if (!cases.length) throw new SubmissionError('unsupported', 'No test cases are available');
    cases.sort((a, b) => Number(b.is_sample) - Number(a.is_sample) || a.test_case_id - b.test_case_id);
    let id;
    try {
      id = await transaction(async db => {
        const [insert] = await db.execute("INSERT INTO submissions (user_id, problem_id, source_code, source_sha256, idempotency_key, language, status, total_test_cases) VALUES (?, ?, ?, ?, ?, 'cpp', 'Pending', ?)", [userId, problemId, source, hash, key, cases.length]);
        await db.execute('INSERT INTO submission_audit (submission_id, old_status, new_status) VALUES (?, NULL, ?)', [insert.insertId, 'Pending']);
        return insert.insertId;
      });
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      const [winner] = await query('SELECT submission_id, problem_id, source_sha256 FROM submissions WHERE user_id = ? AND idempotency_key = ?', [userId, key]);
      if (!winner[0] || winner[0].problem_id !== problemId || winner[0].source_sha256 !== hash) throw new SubmissionError('conflict', 'Idempotency key conflict');
      return winner[0].submission_id;
    }
    jobs.add(id);
    schedule(() => { void evaluate(id, userId, problem, source, cases); });
    return id;
    } finally { admitting -= 1; }
  }
  async function detail(id, userId) {
    const [rows] = await query(`SELECT s.submission_id, s.user_id, s.problem_id, s.source_code, s.language, s.status, s.execution_time_ms, s.memory_usage_kb, s.passed_test_cases, s.total_test_cases, s.submitted_at, s.evaluation_started_at, p.slug AS problem_slug, p.title AS problem_title, p.difficulty FROM submissions s JOIN problems p ON p.problem_id = s.problem_id WHERE s.submission_id = ? AND s.user_id = ?`, [id, userId]);
    const submission = rows[0];
    if (!submission) return null;
    const staleSince = submission.status === 'Running' ? submission.evaluation_started_at : submission.submitted_at;
    if (['Pending', 'Running'].includes(submission.status) && staleSince && !jobs.has(id) && Date.now() - new Date(staleSince).getTime() > staleMinutes * 60_000) {
      if (await markInternal(id, submission.status)) submission.status = 'Internal Error';
    }
    const [results] = await query(`SELECT sr.test_case_id, tc.is_sample, sr.is_passed, sr.execution_time_ms, sr.memory_usage_kb, CASE WHEN tc.is_sample = 1 THEN tc.input_data ELSE NULL END AS input_data, CASE WHEN tc.is_sample = 1 THEN tc.expected_output ELSE NULL END AS expected_output, CASE WHEN tc.is_sample = 1 THEN sr.actual_output ELSE NULL END AS actual_output, CASE WHEN tc.is_sample = 1 THEN sr.error_message ELSE NULL END AS error_message FROM submission_results sr JOIN test_cases tc ON tc.test_case_id = sr.test_case_id WHERE sr.submission_id = ? ORDER BY sr.test_case_id`, [id]);
    const driver = getDriver(submission.problem_id, submission.problem_slug);
    const visibleResults = results.map(result => {
      if (!result.is_sample || result.input_data === null) return result;
      const rawInput = result.input_data;
      return { ...result,
        input_data: [46, 56].includes(submission.problem_id) ? rawInput.split(/\r?\n/)[0] : rawInput,
        ...(driver ? { display_input: displayInput(driver, rawInput),
          display_expected_output: displayOutput(driver, result.expected_output, rawInput),
          display_actual_output: displayOutput(driver, result.actual_output, rawInput) } : {}) };
    });
    return { ...submission, ...reportCounts(submission, results.length), results: visibleResults, test_results: visibleResults };
  }
  async function history(userId, limit) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('Invalid history limit');
    const [rows] = await query(`SELECT s.submission_id, s.problem_id, p.slug AS problem_slug, p.title AS problem_title, p.difficulty, s.status, s.execution_time_ms, s.passed_test_cases, s.total_test_cases, s.submitted_at, (SELECT COUNT(*) FROM submission_results sr WHERE sr.submission_id = s.submission_id) AS executed_count FROM submissions s JOIN problems p ON p.problem_id = s.problem_id WHERE s.user_id = ? ORDER BY s.submitted_at DESC, s.submission_id DESC LIMIT ${limit}`, [userId]);
    return rows.map(({ executed_count, ...row }) => ({ ...row, ...reportCounts(row, Number(executed_count ?? 0)) }));
  }
  async function recoverStale() {
    const [rows] = await query("SELECT submission_id, status FROM submissions WHERE (status = 'Pending' AND submitted_at < NOW() - INTERVAL 5 MINUTE) OR (status = 'Running' AND evaluation_started_at < NOW() - INTERVAL 5 MINUTE) LIMIT 100");
    for (const row of rows) if (!jobs.has(row.submission_id)) await markInternal(row.submission_id, row.status);
  }
  async function ready() {
    const [columns] = await query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'submissions' AND COLUMN_NAME IN ('idempotency_key', 'source_sha256', 'evaluation_started_at', 'evaluation_finished_at')");
    if (new Set(columns.map(row => row.COLUMN_NAME)).size !== 4) return false;
    const [indexes] = await query("SELECT INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'submissions' AND INDEX_NAME IN ('uq_submission_user_key', 'idx_submission_stale') ORDER BY INDEX_NAME, SEQ_IN_INDEX");
    const matches = (name, unique, expected) => {
      const parts = indexes.filter(row => row.INDEX_NAME === name);
      return parts.length === expected.length && parts.every((row, index) => Number(row.NON_UNIQUE) === (unique ? 0 : 1) && Number(row.SEQ_IN_INDEX) === index + 1 && row.COLUMN_NAME === expected[index]);
    };
    return matches('uq_submission_user_key', true, ['user_id', 'idempotency_key']) && matches('idx_submission_stale', false, ['status', 'evaluation_started_at']);
  }
  if (autoRecover) {
    const timer = setInterval(() => { void ready().then(available => { if (available) return recoverStale(); }).catch(() => {}); }, 60_000);
    timer.unref?.();
  }
  return { submit, existing, detail, history, ready, recoverStale };
}
export const formalSubmissionService = createFormalSubmissionService({ autoRecover: true });
