import React from 'react';

const errorClass = 'mt-2 rounded border border-rose-500/20 bg-rose-500/10 p-2 text-rose-300';
const warningClass = 'mt-2 rounded border border-amber-500/20 bg-amber-500/10 p-2 text-amber-200';
const detailText = 'mt-2 whitespace-pre-wrap break-words font-mono text-xs';

export function ExecutionDiagnostics({ verdict, compilerOutput, stderr, diagnosticOutput }) {
  const compiler = compilerOutput?.trim(), runtime = stderr?.trim(), stored = diagnosticOutput?.trim();
  return <>
    {compiler && (verdict === 'Compilation Error'
      ? <div className={errorClass}><p className="font-semibold">Compilation error</p><pre className={detailText}>{compiler}</pre></div>
      : <details className={warningClass}><summary className="cursor-pointer font-semibold">Compiler warnings and notes</summary><pre className={detailText}>{compiler}</pre></details>)}
    {runtime && (verdict === 'Runtime Error'
      ? <div className={errorClass}><p className="font-semibold">Runtime error</p><pre className={detailText}>{runtime}</pre></div>
      : <details className="mt-2 rounded border border-slate-700 bg-slate-900 p-2 text-slate-300"><summary className="cursor-pointer font-semibold">Program stderr</summary><pre className={detailText}>{runtime}</pre></details>)}
    {stored && (verdict === 'Compilation Error' || verdict === 'Runtime Error'
      ? <div className={errorClass}><p className="font-semibold">{verdict === 'Compilation Error' ? 'Compilation error' : 'Runtime error'}</p><pre className={detailText}>{stored}</pre></div>
      : /warning:/i.test(stored)
        ? <details className={warningClass}><summary className="cursor-pointer font-semibold">Compiler warnings and notes</summary><pre className={detailText}>{stored}</pre></details>
        : <details className="mt-2 rounded border border-slate-700 bg-slate-900 p-2 text-slate-300"><summary className="cursor-pointer font-semibold">Diagnostic output</summary><pre className={detailText}>{stored}</pre></details>)}
  </>;
}
