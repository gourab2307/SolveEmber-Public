import React from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from './StatusBadge';
import { ExecutionDiagnostics } from './ExecutionDiagnostics';
import { displayText, formatMemoryKb, formatRuntimeMs } from '../utils/resultPresentation';

export function FormalResult({ submission }) {
  if (submission.status === 'idle') return null;
  if (submission.status === 'submitting') return <p role="status" className="text-sky-300">Submitting solution…</p>;
  if (submission.status === 'error') return <p role="alert" className="text-amber-300">{submission.error} Your draft is preserved. Retry with the same submission key.</p>;
  const data = submission.data;
  return <div className="space-y-3 text-sm">
    <div role="status" className="flex flex-wrap items-center gap-2 font-semibold text-sky-300">Submission #{submission.id}<StatusBadge status={data?.status ?? 'Pending'} size="sm"/></div>
    {data && Number.isInteger(data.total_test_cases) && <>
      <p className="text-slate-300">Tests passed: {data.passed_test_cases} / {data.total_test_cases}</p>
      {Number.isInteger(data.executed_test_cases) && <p className="text-slate-400">{data.executed_test_cases} executed · {data.failed_test_cases} failed{data.skipped_test_cases > 0 ? ' · ' + data.skipped_test_cases + ' skipped' : ''}</p>}
      <p className="text-slate-400">Runtime: {formatRuntimeMs(data.execution_time_ms)} · Memory: {formatMemoryKb(data.memory_usage_kb)}</p>
      <p className="text-slate-400">Language: {data.language === 'cpp' ? 'C++17' : displayText(data.language)} · Submitted: {displayText(data.submitted_at)}</p>
      {data.status === 'Internal Error' && <p className="text-amber-300">The execution service could not finish this evaluation. It was not counted as an attempt. You may submit again later.</p>}
      {data.test_results?.filter(item => item.is_sample).map(item => <div key={item.test_case_id} className="rounded border border-slate-700 p-2">
        <p className="font-semibold">{item.is_passed ? '✓' : '✕'} Public sample · {item.is_passed ? 'Passed' : 'Failed'}</p>
        <p className="mt-2 text-slate-400">Input</p><pre className="whitespace-pre-wrap break-words">{displayText(item.display_input ?? item.input_data)}</pre>
        <p className="mt-2 text-slate-400">Expected Output</p><pre className="whitespace-pre-wrap break-words">{displayText(item.display_expected_output ?? item.expected_output)}</pre>
        <p className="mt-2 text-slate-400">Actual Output</p><pre className="whitespace-pre-wrap break-words">{displayText(item.display_actual_output ?? item.actual_output)}</pre>
        <ExecutionDiagnostics verdict={data.status} diagnosticOutput={item.error_message}/>
      </div>)}
    </>}
    <Link className="inline-block text-sky-400 underline" to={'/submissions/' + submission.id}>View submission details</Link>
  </div>;
}
