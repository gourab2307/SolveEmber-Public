import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { ExecutionDiagnostics } from './ExecutionDiagnostics';
import { displayText, formatMemoryKb, formatRuntimeSeconds, plural } from '../utils/resultPresentation';

export function RunResults({ run, samples }) {
  const [selected, setSelected] = useState(0);
  useEffect(() => setSelected(0), [run.results]);
  if (run.status === 'idle') return <p className="text-slate-400">Run your code to see actual output.</p>;
  if (run.status === 'running') return <p role="status" className="text-sky-300">Running code…</p>;
  if (run.status === 'error') return <p role="alert" className="text-amber-300">{run.error}</p>;
  const results = run.results ?? [];
  if (!results.length) return <p className="text-slate-400">No results returned.</p>;
  const index = Math.min(selected, results.length - 1), result = results[index];
  const sample = samples.find(item => item.test_case_id === result.test_case_id);
  const passed = results.filter(item => item.verdict === 'Accepted').length;
  return <div className="space-y-3">
    {run.mode === 'samples' && <>
      <p className="text-slate-300">{passed} / {samples.length} public {plural(samples.length, 'case')} passed · {results.length} executed{run.skipped_test_cases > 0 ? ' · ' + run.skipped_test_cases + ' skipped' : ''}</p>
      <div role="tablist" aria-label="Run test cases" className="flex gap-2 overflow-x-auto">
        {results.map((item, position) => <button key={item.test_case_id ?? position} type="button" role="tab"
          aria-selected={position === index} onClick={() => setSelected(position)}
          className={'inline-flex items-center gap-1 rounded border px-2 py-1 ' + (position === index ? 'border-sky-500 bg-slate-800' : 'border-slate-700 bg-slate-950')}>
          {item.verdict === 'Accepted' ? <CheckCircle2 size={13} className="text-emerald-400"/> : <XCircle size={13} className="text-rose-400"/>}
          Case {position + 1}
        </button>)}
      </div>
    </>}
    {run.skipped_test_cases > 0 && <p className="text-amber-300">{run.skipped_test_cases} sample {plural(run.skipped_test_cases, 'case')} {run.skipped_test_cases === 1 ? 'was' : 'were'} skipped after compilation failed.</p>}
    <section className="rounded-lg border border-slate-700 bg-slate-950 p-3">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{run.mode === 'custom' ? 'Custom input' : 'Sample ' + (index + 1)}</h3><StatusBadge status={result.verdict} size="sm"/></div>
      {(sample || result.display_input) && <><p className="mt-2 text-slate-400">Input</p><pre className="whitespace-pre-wrap break-words">{displayText(result.display_input ?? sample?.display_input ?? sample?.input_data)}</pre></>}
      {run.mode === 'samples' && <><p className="mt-2 text-slate-400">Expected Output</p><pre className="whitespace-pre-wrap break-words">{displayText(result.display_expected_output ?? sample?.display_output ?? result.expected_output)}</pre></>}
      <p className="mt-2 text-slate-400">Actual Output</p><pre className="whitespace-pre-wrap break-words">{displayText(result.display_actual_output ?? result.actual_output)}</pre>
      <ExecutionDiagnostics verdict={result.verdict} compilerOutput={result.compiler_output} stderr={result.stderr}/>
      <p className="mt-2 text-slate-500">Runtime: {formatRuntimeSeconds(result.execution_time_seconds)} · Memory: {formatMemoryKb(result.memory_kb)}</p>
    </section>
  </div>;
}
