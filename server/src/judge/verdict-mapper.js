import { validateOutput } from './output-validator.js';
export function mapVerdict(result, { problemId, slug, input, expectedOutput }) {
  const base = { stdout: result.stdout, stderr: result.stderr, compilerOutput: result.compile_output, executionTimeSeconds: result.time, memoryKb: result.memory };
  const status = result.statusId;
  if (status === 1) return { verdict: 'Pending', ...base };
  if (status === 2) return { verdict: 'Running', ...base };
  if (status === 3) return { verdict: expectedOutput === null ? 'Completed' : validateOutput(problemId, slug, input, expectedOutput, result.stdout ?? '') ? 'Accepted' : 'Wrong Answer', ...base };
  if (status === 4) return { verdict: 'Wrong Answer', ...base };
  if (status === 5) return { verdict: 'Time Limit Exceeded', ...base };
  if (status === 6) return { verdict: 'Compilation Error', ...base };
  if (/memory limit exceeded/i.test(result.description ?? '')) return { verdict: 'Memory Limit Exceeded', ...base };
  if (status >= 7 && status <= 12) return { verdict: 'Runtime Error', ...base };
  return { verdict: 'Internal Error', ...base };
}
