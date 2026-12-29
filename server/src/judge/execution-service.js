import { createHash } from 'node:crypto';
import { buildCode } from './code-builder.js';
import { getDriver } from './driver-registry.js';
import { createJudge0Client, JudgeProviderError } from './judge0-client.js';
import { executionConfig } from './execution-config.js';
import { executionQuota } from './execution-quota.js';
import { mapVerdict } from './verdict-mapper.js';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export function createExecutionService(settings = executionConfig, client = settings.enabled ? createJudge0Client(settings) : null, wait = sleep, quota = executionQuota) {
  const inFlight = new Map();
  let active = 0;
  let languagePromise;
  async function run({ userId, problemId, slug, source, input, expectedOutput }) {
    if (!settings.enabled) throw new JudgeProviderError('disabled', 'Execution is disabled');
    const driver = getDriver(problemId, slug);
    if (!driver) throw new JudgeProviderError('unsupported', 'Function execution is unavailable for this problem');
    if (typeof source !== 'string' || !source.trim() || Buffer.byteLength(source) > settings.maxSourceBytes) throw new JudgeProviderError('source_limit', 'Invalid solution size');
    if (typeof input !== 'string' || Buffer.byteLength(input) > settings.maxInputBytes || (expectedOutput !== null && typeof expectedOutput !== 'string')) throw new JudgeProviderError('input_limit', 'Invalid test input');
    try { driver.parser(input); } catch { throw new JudgeProviderError('input_limit', 'Invalid test input'); }
    const key = createHash('sha256').update(JSON.stringify([userId, problemId, slug, source, input, expectedOutput])).digest('hex');
    if (inFlight.has(key)) return inFlight.get(key);
    if (active >= settings.maxConcurrent) throw new JudgeProviderError('busy', 'Execution capacity reached');
    active += 1;
    const job = (async () => {
      if (!languagePromise) languagePromise = client.cppLanguage().catch(error => { languagePromise = null; throw error; });
      const language = await languagePromise;
      const reservation = settings.provider === 'onlinecompiler' ? await quota.reserve(userId) : null;
      if (reservation) await quota.markAttempted(reservation);
      const token = await client.createSubmission({ source: buildCode(problemId, slug, source), input, languageId: language.id });
      if (reservation) await quota.confirm(reservation);
      for (let poll = 0; poll < settings.maxPolls; poll += 1) {
        const result = await client.getSubmission(token);
        const verdict = mapVerdict(result, { problemId, slug, input, expectedOutput });
        if (verdict.verdict !== 'Pending' && verdict.verdict !== 'Running') return verdict;
        if (poll < settings.maxPolls - 1) await wait(Math.min(250 * 2 ** poll, 2000));
      }
      throw new JudgeProviderError('poll_limit', 'Judge0 processing deadline reached');
    })();
    inFlight.set(key, job);
    try { return await job; } finally { inFlight.delete(key); active -= 1; }
  }
  return { execute: run };
}
