import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { execute } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { getDriver } from '../judge/driver-registry.js';
import { displayInput, displayOutput } from '../judge/display-format.js';
import { createExecutionService } from '../judge/execution-service.js';
import { executionConfig } from '../judge/execution-config.js';
import { executionQuota, QuotaError } from '../judge/execution-quota.js';
import { formalSubmissionService } from '../services/formal-submission-service.js';
import { randomInt } from 'node:crypto';

const bodySchema = z.object({ problem_id: z.number().int().positive(), source_code: z.string(), mode: z.enum(['samples', 'custom']), custom_input: z.string().optional() }).strict();
const resultFields = result => ({ verdict: result.verdict, actual_output: result.stdout ?? '', execution_time_seconds: result.executionTimeSeconds ?? null,
  memory_kb: result.memoryKb ?? null, compiler_output: result.compilerOutput ?? null, stderr: result.stderr ?? null });

export function createSubmissionRouter({ query = execute, execution = createExecutionService(), settings = executionConfig, formal = formalSubmissionService, quota = executionQuota } = {}) {
  const router = Router();
  const active = new Set();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, keyGenerator: request => String(request.session.user_id), standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Run limit reached. Please try again later.' } });
  const quotaProtected = settings.provider === 'onlinecompiler';
  const quotaFailure = (error, response) => {
    if (error.code === 'quota_limit' && error.resetAt) {
      response.set('Retry-After', String(Math.max(1, Math.ceil((Date.parse(error.resetAt) - Date.now()) / 1000))));
      return response.status(429).json({ error: `Execution limit reached. Please try again after ${new Date(error.resetAt).toUTCString()}.`, retry_at: error.resetAt });
    }
    return response.status(503).json({ error: 'Execution usage accounting is temporarily unavailable. Please try again later.' });
  };
  router.get('/run-status', requireAuth, async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ data: { available: settings.enabled === true && (!quotaProtected || await quota.ready()) } });
  });
  router.get('/submit-status', requireAuth, async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    const providerReady = settings.enabled === true && (!quotaProtected || await quota.ready());
    try {
      const databaseReady = await formal.ready();
      return response.json({ data: { available: providerReady && databaseReady, database_ready: databaseReady, provider_ready: providerReady } });
    } catch {
      return response.json({ data: { available: false, database_ready: false, provider_ready: providerReady } });
    }
  });
  router.post('/run', requireAuth, limiter, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (!settings.enabled) return response.status(503).json({ error: 'Code execution is not configured yet.' });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: 'Invalid run request.' });
    const { problem_id, source_code, mode, custom_input } = parsed.data;
    if (!source_code.trim() || Buffer.byteLength(source_code) > settings.maxSourceBytes ||
      (mode === 'custom' && (typeof custom_input !== 'string' || Buffer.byteLength(custom_input) > settings.maxInputBytes)) ||
      (mode === 'samples' && custom_input !== undefined)) return response.status(400).json({ error: 'Source or input is missing or too large.' });
    if (quotaProtected) { try { await quota.check(request.session.user_id); } catch (error) { return quotaFailure(error, response); } }
    const key = `${request.session.user_id}:${problem_id}`;
    if (active.has(key)) return response.status(409).json({ error: 'A run is already in progress for this problem.' });
    active.add(key);
    try {
      const [problems] = await query('SELECT problem_id, slug FROM problems WHERE problem_id = ?', [problem_id]);
      const problem = problems[0];
      const driver = problem && getDriver(problem.problem_id, problem.slug);
      if (!driver) return response.status(404).json({ error: 'Run is unavailable for this problem.' });
      if (mode === 'custom') {
        let oracleN;
        try { oracleN = driver.oracle ? driver.customParser(custom_input).n : null; if (!driver.oracle) driver.parser(custom_input); }
        catch { return response.status(400).json({ error: 'Custom input does not match this problem’s input format.' }); }
        const privateAnswer = driver.oracle ? randomInt(1, oracleN + 1) : null;
        const result = await execution.execute({ userId: request.session.user_id, problemId: problem_id, slug: problem.slug, source: source_code,
          input: driver.oracle ? `${oracleN}\n${privateAnswer}` : custom_input,
          expectedOutput: driver.oracle ? String(privateAnswer) : null });
        return response.json({ data: { mode, results: [driver.oracle ? { ...resultFields(result), actual_output: '', compiler_output: null, stderr: null,
          display_input: 'n = ' + oracleN } : { ...resultFields(result), display_input: displayInput(driver, custom_input),
          display_actual_output: result.stdout == null ? null : displayOutput(driver, result.stdout, custom_input) }] } });
      }
      const [samples] = await query('SELECT test_case_id, input_data, expected_output FROM test_cases WHERE problem_id = ? AND is_sample = 1 ORDER BY test_case_id ASC LIMIT 10', [problem_id]);
      if (!samples.length) return response.status(404).json({ error: 'No public sample cases are available.' });
      const results = [];
      for (const sample of samples) {
        const result = await execution.execute({ userId: request.session.user_id, problemId: problem_id, slug: problem.slug, source: source_code, input: sample.input_data, expectedOutput: sample.expected_output });
        results.push({ test_case_id: sample.test_case_id, expected_output: sample.expected_output, ...resultFields(result),
          display_input: displayInput(driver, sample.input_data),
          display_expected_output: displayOutput(driver, sample.expected_output, sample.input_data),
          display_actual_output: result.stdout == null ? null : displayOutput(driver, result.stdout, sample.input_data) });
        if (result.verdict === 'Compilation Error') break;
      }
      return response.json({ data: { mode, results, total_test_cases: samples.length, executed_test_cases: results.length,
        skipped_test_cases: samples.length - results.length } });
    } catch (error) {
      if (error instanceof QuotaError || ['quota_limit', 'quota_unavailable'].includes(error.code)) return quotaFailure(error, response);
      if (error.code === 'input_limit' || error.code === 'source_limit') return response.status(400).json({ error: error.message });
      if (error.code === 'busy') return response.status(503).json({ error: 'Execution is busy. Please try again later.' });
      if (error.code === 'rate_limit' || error.httpStatus === 429) {
        if (/^[1-9]\d{0,3}$/.test(error.retryAfter ?? '')) response.set('Retry-After', error.retryAfter);
        return response.status(503).json({ error: 'The execution provider is rate limited. Please try again later.' });
      }
      if ([502, 503].includes(error.httpStatus) && /^[1-9]\d{0,3}$/.test(error.retryAfter ?? '')) response.set('Retry-After', error.retryAfter);
      if (error.code === 'disabled' || error.code === 'unavailable' || error.code === 'poll_limit' || [502, 503].includes(error.httpStatus))
        return response.status(503).json({ error: 'The execution provider is unavailable. Please try again later.' });
      if (error.code === 'credentials' || error.code === 'invalid_request' || error.code === 'language')
        return response.status(503).json({ error: 'The execution provider needs configuration. Please try again later.' });
      return response.status(503).json({ error: 'Run could not be completed. Please try again later.' });
    } finally { active.delete(key); }
  });
  const submitLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, keyGenerator: request => String(request.session.user_id), standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Submission limit reached. Please try again later.' } });
  router.post('/', requireAuth, submitLimiter, async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (!settings.enabled) return response.status(503).json({ error: 'Code execution is not configured yet.' });
    const body = request.body;
    if (!body || Object.keys(body).some(key => !['problem_id', 'source_code', 'idempotency_key'].includes(key)) ||
      !Number.isSafeInteger(body.problem_id) || body.problem_id < 1 || typeof body.source_code !== 'string' ||
      !body.source_code.trim() || Buffer.byteLength(body.source_code) > settings.maxSourceBytes ||
      typeof body.idempotency_key !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.idempotency_key))
      return response.status(400).json({ error: 'Invalid submission request.' });
    try {
      if (!await formal.ready()) return response.status(503).json({ error: 'Submission storage is not configured yet.' });
      if (quotaProtected) {
        const existingId = await formal.existing({ userId: request.session.user_id, problemId: body.problem_id, source: body.source_code, key: body.idempotency_key });
        if (existingId) return response.status(202).json({ message: 'Submission already queued', data: { submission_id: existingId, status: 'Pending' } });
        try { await quota.check(request.session.user_id); } catch (error) { return quotaFailure(error, response); }
      }
      const id = await formal.submit({ userId: request.session.user_id, problemId: body.problem_id, source: body.source_code, key: body.idempotency_key });
      return response.status(202).json({ message: 'Submission queued', data: { submission_id: id, status: 'Pending' } });
    } catch (error) {
      if (error.code === 'conflict') return response.status(409).json({ error: error.message });
      if (error.code === 'unsupported') return response.status(404).json({ error: error.message });
      if (error.code === 'busy') return response.status(503).json({ error: 'Evaluation capacity is busy. Please try again later.' });
      return response.status(503).json({ error: 'Submission service is temporarily unavailable.' });
    }
  });
  router.get('/my-history', requireAuth, async (request, response) => {
    const limit = request.query.limit === undefined ? 20 : Number(request.query.limit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) return response.status(400).json({ error: 'Invalid history limit.' });
    try { const rows = await formal.history(request.session.user_id, limit); response.set('Cache-Control', 'no-store'); return response.json({ data: rows, count: rows.length }); }
    catch { return response.status(503).json({ error: 'Submission history is unavailable.' }); }
  });
  router.get('/:submission_id', requireAuth, async (request, response) => {
    const id = Number(request.params.submission_id);
    if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid submission ID.' });
    try {
      const detail = await formal.detail(id, request.session.user_id);
      if (!detail) return response.status(404).json({ error: 'Submission not found.' });
      response.set('Cache-Control', 'no-store');
      return response.json({ data: detail });
    } catch { return response.status(503).json({ error: 'Submission details are unavailable.' }); }
  });
  return router;
}
