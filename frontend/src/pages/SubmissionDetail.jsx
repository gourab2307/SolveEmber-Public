import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { ExecutionDiagnostics } from '../components/ExecutionDiagnostics';
import { displayText, formatMemoryKb, formatRuntimeMs } from '../utils/resultPresentation';
import { formatDashboardTimestamp } from '../utils/dashboardData';
import '../dashboard.css';

const ReadOnlyEditor = lazy(() => import('@monaco-editor/react'));
const metric = (name,value) => <div className="rounded-lg border border-ember-border bg-ember-card p-3"><p className="text-xs text-ember-muted">{name}</p><p className="mt-1 text-lg font-semibold">{value}</p></div>;
export const SubmissionDetail = () => {
  const { id } = useParams();
  const [submission, setSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true; setLoading(true);
    api.submissions.get(Number(id)).then(result => { if (active) { setSubmission(result.data); setError(''); } })
      .catch(failure => { if (active) setError(failure.message || 'Submission unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  const copy = async () => { try { await navigator.clipboard.writeText(submission.source_code || ''); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } };
  if (loading) return <p role="status" className="min-h-screen bg-ember-bg p-10 text-center text-ember-muted">Loading submission…</p>;
  if (error || !submission) return <div className="min-h-screen bg-ember-bg p-10 text-center"><p role="alert" className="text-rose-400">{error || 'Submission unavailable.'}</p><Link to="/submissions" className="mt-3 inline-block text-ember-coral">Back to submissions</Link></div>;
  const results = submission.results || [];
  const executed = Number.isInteger(submission.executed_test_cases) ? submission.executed_test_cases : results.length;
  const failed = Number.isInteger(submission.failed_test_cases) ? submission.failed_test_cases : Math.max(0, executed - Number(submission.passed_test_cases || 0));
  const skipped = Number.isInteger(submission.skipped_test_cases) ? submission.skipped_test_cases : Math.max(0, Number(submission.total_test_cases || 0) - executed);
  return <div className="min-h-screen bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-8"><div className="mx-auto max-w-6xl space-y-4"><Link to="/submissions" className="inline-flex items-center gap-1 text-sm text-ember-muted hover:text-ember-coral"><ArrowLeft size={16}/> Back to submissions</Link>
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">{submission.problem_title}</h1><div className="mt-1 flex items-center gap-2 text-xs text-ember-muted">Submission #{submission.submission_id}<DifficultyBadge difficulty={submission.difficulty}/><span>{formatDashboardTimestamp(submission.submitted_at)}</span></div></div><Link to={`/problems/${submission.problem_slug}`} className="rounded-lg bg-ember-coral px-3 py-2 text-sm font-semibold text-black hover:brightness-110">Retry problem</Link></header>
    <section className="rounded-xl border border-ember-border bg-ember-card p-4"><div className="flex flex-wrap items-center gap-3"><StatusBadge status={submission.status}/><span className="text-sm text-ember-muted">{submission.passed_test_cases} / {submission.total_test_cases} tests passed</span></div><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{metric('Runtime',formatRuntimeMs(submission.execution_time_ms))}{metric('Memory',formatMemoryKb(submission.memory_usage_kb))}{metric('Executed / failed',`${executed} / ${failed}`)}{metric('Skipped',skipped)}</div><p className="mt-3 text-xs text-ember-muted">Language: {submission.language === 'cpp' ? 'C++17' : displayText(submission.language)}</p></section>
    <section className="overflow-hidden rounded-xl border border-ember-border bg-ember-card"><div className="flex items-center justify-between border-b border-ember-border px-4 py-2 text-sm"><h2 className="font-semibold">{submission.language === 'cpp' ? 'solution.cpp' : 'Submitted source'}</h2><button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded px-2 py-1 text-ember-coral hover:bg-ember-elevated">{copied ? <Check size={15}/> : <Copy size={15}/>} {copied ? 'Copied' : 'Copy code'}</button></div><Suspense fallback={<pre className="overflow-x-auto p-4 font-mono text-xs">{submission.source_code}</pre>}><ReadOnlyEditor height="360px" language={submission.language === 'cpp' ? 'cpp' : 'python'} theme="vs-dark" value={submission.source_code || ''} options={{ readOnly:true, domReadOnly:true, minimap:{enabled:false}, scrollBeyondLastLine:false, automaticLayout:true, fontSize:13, lineNumbers:'on' }}/></Suspense></section>
    <section className="rounded-xl border border-ember-border bg-ember-card p-4"><h2 className="font-semibold">Test case results</h2>{!results.length ? <p className="mt-2 text-sm text-ember-muted">No per-case results are available.</p> : <div className="mt-3 space-y-2">{results.map((item,index) => <div key={item.test_case_id || index} className="rounded-lg border border-ember-border bg-ember-elevated p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className={item.is_passed ? 'text-emerald-400' : 'text-rose-400'}>{item.is_passed ? 'Passed' : 'Failed'} · {item.is_sample ? `Public sample ${index+1}` : 'Hidden case'}</span><span className="text-xs text-ember-muted">{formatRuntimeMs(item.execution_time_ms)} · {formatMemoryKb(item.memory_usage_kb)}</span></div>{item.is_sample ? <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">{[['Input',item.display_input ?? item.input_data],['Expected',item.display_expected_output ?? item.expected_output],['Actual',item.display_actual_output ?? item.actual_output]].map(([name,value]) => <div key={name}><p className="text-ember-muted">{name}</p><pre className="mt-1 whitespace-pre-wrap break-words rounded bg-ember-card p-2 font-mono">{displayText(value)}</pre></div>)}</div> : <p className="mt-1 text-xs text-ember-muted">Hidden inputs and outputs are protected.</p>}{item.is_sample && <ExecutionDiagnostics verdict={submission.status} diagnosticOutput={item.error_message}/>}</div>)}</div>}</section>
  </div></div>;
};
