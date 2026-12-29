import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, BookOpen, Check, ChevronLeft, ChevronRight, FlaskConical, Focus, List, LoaderCircle, Play, RotateCcw, Send, Shuffle, UserRound } from 'lucide-react';
import { api } from '../services/api';
import { CodeEditor } from '../components/CodeEditor';
import { RunResults } from '../components/RunResults';
import { FormalResult } from '../components/FormalResult';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { SolveEmberLogo } from '../components/SolveEmberLogo';
import { useAuth } from '../context/AuthContext';
import { useProblemDraft } from '../hooks/useProblemDraft';
import { browserStorage, defaults, readPreferences, writePreferences } from '../utils/workspacePreferences';
import { getNavigationCatalog, neighborProblem } from '../utils/problemNavigation';
import './problemWorkspace.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
function ProblemWorkspace({ problem, userId }) {
  const navigate = useNavigate();
  const { code, change, save, reset, status, key, previousDraft } = useProblemDraft(problem.problem_id, userId, problem.starter_code_cpp || '', problem.template_version);
  const [showPreviousDraft, setShowPreviousDraft] = useState(false);
  const sampleInput = item => item?.display_input ?? item?.input_data;
  const sampleOutput = item => item?.display_output ?? item?.expected_output;
  const [leftTab, setLeftTab] = useState('description');
  const [bottomTab, setBottomTab] = useState('tests');
  const [inputMode, setInputMode] = useState('samples');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [customInput, setCustomInput] = useState('');
  const [customError, setCustomError] = useState('');
  const [navigationError, setNavigationError] = useState('');
  const [navigating, setNavigating] = useState(false);
  const [runAvailable, setRunAvailable] = useState(false);
  const [submitAvailable, setSubmitAvailable] = useState(false);
  const [submission, setSubmission] = useState({ status: 'idle', id: null, data: null, error: '' });
  const [activeOutput, setActiveOutput] = useState('run');
  const submittingRef = useRef(false);
  const submissionKey = useRef(null);
  const [run, setRun] = useState({ status: 'idle', results: [], mode: 'samples', error: '' });
  const runningRef = useRef(false);
  const runController = useRef(null);
  useEffect(() => {
    let active = true;
    api.submissions.runStatus().then(result => { if (active) setRunAvailable(result.data.available); }).catch(() => { if (active) setRunAvailable(false); });
    api.submissions.submitStatus().then(result => { if (active) setSubmitAvailable(result.data.available); }).catch(() => { if (active) setSubmitAvailable(false); });
    return () => { active = false; runController.current?.abort(); };
  }, []);
  const runCode = async () => {
    if (!runAvailable || runningRef.current) return;
    const mode = inputMode;
    if (mode === 'custom' && !customInput.trim()) { setCustomError('Enter input in the format shown by this problem’s public samples.'); return; }
    setCustomError('');
    runningRef.current = true;
    const controller = new AbortController();
    runController.current = controller;
    setRun({ status: 'running', results: [], mode, error: '' });
    setActiveOutput('run');
    setTestsCollapsed(false);
    setBottomTab('output');
    try {
      const result = await api.submissions.run(problem.problem_id, code, mode, customInput, controller.signal);
      if (!controller.signal.aborted) setRun({ status: 'ready', results: result.data.results, skipped_test_cases: result.data.skipped_test_cases ?? 0, mode, error: '' });
    } catch (error) {
      if (!controller.signal.aborted) { const message = error.retryAfter ? `${error.message} Retry after ${error.retryAfter} seconds.` : error.message || 'Run could not be completed.'; setRun({ status: 'error', results: [], mode, error: message }); if (mode === 'custom' && error.status === 400) setCustomError(`${message} Check the input format against a public sample.`); }
    } finally { runningRef.current = false; if (runController.current === controller) runController.current = null; }
  };
  const submitCode = async () => {
    if (!submitAvailable || submittingRef.current || ['Pending', 'Running'].includes(submission.data?.status)) return;
    submittingRef.current = true;
    const key = submissionKey.current?.source === code ? submissionKey.current.key : crypto.randomUUID();
    submissionKey.current = { source: code, key };
    setSubmission({ status: 'submitting', id: null, data: null, error: '' });
    setActiveOutput('submit');
    setTestsCollapsed(false);
    setBottomTab('output');
    try {
      const result = await api.submissions.submit(problem.problem_id, code, key);
      setSubmission({ status: 'queued', id: result.data.submission_id, data: { status: result.data.status }, error: '' });
    } catch (error) {
      setSubmission({ status: 'error', id: null, data: null, error: error.retryAfter ? `${error.message} Retry after ${error.retryAfter} seconds.` : error.message || 'Submission failed.' });
    } finally { submittingRef.current = false; }
  };
  useEffect(() => {
    if (!submission.id || submission.status === 'error' || !['Pending', 'Running'].includes(submission.data?.status)) return undefined;
    let active = true;
    let checking = false;
    const timer = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const result = await api.submissions.get(submission.id);
        if (!['Pending', 'Running'].includes(result.data.status)) submissionKey.current = null;
        if (active) setSubmission(current => ({ ...current, status: 'ready', data: result.data, error: '' }));
      } catch (error) {
        if (active) setSubmission(current => ({ ...current, status: 'error', error: `${error.message} Check submission history before retrying.` }));
      } finally { checking = false; }
    }, 1500);
    return () => { active = false; clearInterval(timer); };
  }, [submission.id, submission.data?.status]);
  const [leftPercent, setLeftPercent] = useState(() => readPreferences(browserStorage()).leftPercent);
  const [bottomHeight, setBottomHeight] = useState(() => readPreferences(browserStorage()).bottomHeight);
  const [testsCollapsed, setTestsCollapsed] = useState(() => readPreferences(browserStorage()).testsCollapsed);
  const [focusMode, setFocusMode] = useState(false);
  useEffect(() => { writePreferences(browserStorage(), { leftPercent, bottomHeight, testsCollapsed }); }, [leftPercent, bottomHeight, testsCollapsed]);
  useEffect(() => { if (!focusMode) return; const escape = event => { if (event.key === 'Escape') setFocusMode(false); }; window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape); }, [focusMode]);
  const resetLayout = () => { setLeftPercent(defaults.leftPercent); setBottomHeight(defaults.bottomHeight); setTestsCollapsed(false); setFocusMode(false); };
  const navigateProblem = async direction => {
    if (navigating) return;
    setNavigating(true); setNavigationError('');
    try { const next = neighborProblem(await getNavigationCatalog(), problem.problem_id, direction); if (next) navigate(`/problems/${next.slug}`); else setNavigationError(`No ${direction} problem is available.`); }
    catch { setNavigationError('Problem navigation is unavailable. Try the catalog.'); }
    finally { setNavigating(false); }
  };
  const copyPublic = async value => { try { await navigator.clipboard.writeText(value ?? ''); } catch { setCustomError('Clipboard access is unavailable in this browser.'); } };
  const layoutRef = useRef(null);
  const rightRef = useRef(null);
  const resizeCleanupRef = useRef(null);
  useEffect(() => () => resizeCleanupRef.current?.(), []);
  const samples = problem.sample_test_cases || [];
  const sample = samples[sampleIndex];
  const startResize = direction => event => {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeCleanupRef.current?.();
    const move = pointer => {
      if (direction === 'columns' && layoutRef.current) {
        const box = layoutRef.current.getBoundingClientRect();
        setLeftPercent(clamp((pointer.clientX - box.left) / box.width * 100, 28, 68));
      } else if (direction === 'bottom' && rightRef.current) {
        const box = rightRef.current.getBoundingClientRect();
        setBottomHeight(clamp(box.bottom - pointer.clientY, 150, Math.max(150, box.height - 200)));
      }
    };
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); resizeCleanupRef.current = null; };
    resizeCleanupRef.current = stop;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop, { once: true });
    window.addEventListener('pointercancel', stop, { once: true });
  };
  const canRun = runAvailable && run.status !== 'running' && problem.execution_mode === 'function';
  const canSubmit = submitAvailable && submission.status !== 'submitting' && !['Pending', 'Running'].includes(submission.data?.status) && problem.execution_mode === 'function';
  return <div className="flex min-h-screen min-w-0 flex-col gap-2 bg-ember-bg p-2 text-ember-text sm:p-3 lg:h-dvh lg:min-h-0 lg:overflow-hidden">
    <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-ember-border bg-ember-card px-2 py-1.5 sm:px-3" aria-label="Workspace toolbar">
      <div className="flex min-w-0 items-center gap-1 sm:gap-2"><Link to="/dashboard" className="mr-1 shrink-0" title="SolveEmber dashboard" aria-label="SolveEmber dashboard"><SolveEmberLogo compact hideWordmarkOnMobile/></Link><Link to="/problems" className="workspace-tool" title="Problem List"><List size={16}/><span className="hidden sm:inline">Problem List</span></Link><button type="button" disabled={navigating} onClick={() => navigateProblem('previous')} className="workspace-icon" title="Previous problem" aria-label="Previous problem"><ChevronLeft size={17}/></button><button type="button" disabled={navigating} onClick={() => navigateProblem('next')} className="workspace-icon" title="Next problem" aria-label="Next problem"><ChevronRight size={17}/></button><button type="button" disabled={navigating} onClick={() => navigateProblem('random')} className="workspace-icon" title="Random problem" aria-label="Random problem"><Shuffle size={16}/></button></div>
      <div className="flex items-center gap-2"><button type="button" title="Run (Cmd/Ctrl+Enter in editor)" disabled={!canRun} onClick={runCode} aria-describedby="execution-unavailable" className="workspace-tool bg-ember-elevated disabled:opacity-50">{run.status === 'running' ? <LoaderCircle size={15} className="animate-spin"/> : <Play size={15}/>}<span>{run.status === 'running' ? 'Running…' : 'Run'}</span></button><button type="button" title="Submit (Cmd/Ctrl+Shift+Enter in editor)" disabled={!canSubmit} onClick={submitCode} aria-describedby="execution-unavailable" className="workspace-tool bg-ember-coral font-semibold text-black disabled:opacity-50">{submission.status === 'submitting' ? <LoaderCircle size={15} className="animate-spin"/> : <Send size={15}/>}<span>{submission.status === 'submitting' ? 'Submitting…' : 'Submit'}</span></button></div>
      <div className="flex items-center gap-1"><button type="button" onClick={() => setFocusMode(value => !value)} className="workspace-icon" title="Focus mode (Escape to exit)" aria-label={focusMode ? 'Exit focus mode' : 'Focus mode'}><Focus size={17}/></button><button type="button" onClick={resetLayout} className="workspace-icon" title="Reset layout" aria-label="Reset layout"><RotateCcw size={17}/></button><details className="relative"><summary className="workspace-icon cursor-pointer list-none" title="Profile menu" aria-label="Profile menu"><UserRound size={17}/></summary><div className="absolute right-0 z-30 mt-2 min-w-36 rounded-lg border border-ember-border bg-ember-card p-2 text-sm shadow-xl"><Link to={userId ? '/dashboard' : '/login'} className="block rounded px-2 py-1.5 hover:bg-ember-elevated">{userId ? 'Dashboard' : 'Sign in'}</Link>{userId && <Link to="/settings/connections" className="block rounded px-2 py-1.5 hover:bg-ember-elevated">Settings</Link>}</div></details></div>
    </header>
    {navigationError && <p role="alert" className="text-xs text-amber-300">{navigationError}</p>}
    <p id="execution-unavailable" className="sr-only">{problem.execution_mode !== 'function' ? 'Code execution is not available for this problem.' : !userId ? 'Sign in to run and submit code.' : runAvailable && submitAvailable ? 'Run evaluates samples or custom input. Submit evaluates the full test suite.' : 'Code execution is not configured yet.'}</p>
    <div ref={layoutRef} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 lg:flex-row lg:gap-0">
      <section className={`${focusMode ? 'hidden' : 'flex'} min-w-0 shrink-0 max-h-[540px] min-h-[280px] flex-col overflow-hidden rounded-xl border border-ember-border bg-ember-card lg:max-h-none lg:min-h-0`} style={{ flexBasis: `${leftPercent}%` }} aria-label="Problem statement">
        <div className="flex flex-wrap items-center gap-2 border-b border-ember-border px-4 py-3"><h1 className="text-lg font-bold text-white">{problem.problem_id}. {problem.title}</h1>{problem.is_solved && <Check size={17} className="text-emerald-400" aria-label="Solved"/>}<DifficultyBadge difficulty={problem.difficulty}/><span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">{problem.topic}</span></div>
        <div role="tablist" aria-label="Problem information" className="flex border-b border-ember-border bg-ember-elevated text-xs"><button role="tab" aria-selected={leftTab === 'description'} onClick={() => setLeftTab('description')} className={`flex items-center gap-1 px-4 py-3 ${leftTab === 'description' ? 'border-b-2 border-ember-coral text-ember-coral' : 'text-slate-400'}`}><BookOpen size={14}/> Description</button><button role="tab" aria-selected={leftTab === 'samples'} onClick={() => setLeftTab('samples')} className={`flex items-center gap-1 px-4 py-3 ${leftTab === 'samples' ? 'border-b-2 border-ember-coral text-ember-coral' : 'text-slate-400'}`}><FlaskConical size={14}/> Sample cases ({samples.length})</button></div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 text-sm text-slate-300">
          {leftTab === 'description' ? <><div className="whitespace-pre-wrap leading-relaxed">{problem.description}</div>{problem.function_signature && <section className="rounded-lg bg-ember-elevated p-3"><h2 className="font-semibold text-ember-coral">Return the result from your function</h2><p className="mt-2 text-xs">{problem.function_signature.name}({problem.function_signature.parameters.map(item => `${item.type} ${item.name}`).join(', ')}) → {problem.function_signature.return_type}</p></section>}{problem.class_signature && <section className="rounded-lg bg-ember-elevated p-3"><h2 className="font-semibold text-ember-coral">Implement {problem.class_signature.name}</h2>{problem.class_signature.methods.map(method => <p key={method.name} className="mt-2 text-xs">{method.name}({method.parameters.map(item => `${item.type} ${item.name}`).join(', ')}) → {method.return_type}</p>)}</section>}{(problem.sample_input || problem.sample_output) && <section><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Example</h2><div className="space-y-2 rounded-lg bg-ember-elevated p-3"><p className="text-xs text-slate-400">Input</p><pre className="whitespace-pre-wrap break-all text-xs">{sampleInput(samples[0]) || problem.sample_input || '—'}</pre><p className="text-xs text-slate-400">Expected output</p><pre className="whitespace-pre-wrap break-all text-xs text-emerald-400">{sampleOutput(samples[0]) || problem.sample_output || '—'}</pre></div></section>}{problem.constraints_text && <section><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Constraints</h2><pre className="whitespace-pre-wrap break-words rounded-lg bg-ember-elevated p-3 text-xs">{problem.constraints_text}</pre></section>}</> : samples.length ? samples.map((item, index) => <div key={item.test_case_id} className="space-y-2 rounded-lg border border-ember-border bg-ember-elevated p-3"><h2 className="font-semibold text-ember-coral">Sample {index + 1}</h2><p className="text-xs text-slate-400">Input</p><pre className="whitespace-pre-wrap break-all text-xs">{sampleInput(item)}</pre><p className="text-xs text-slate-400">Expected output</p><pre className="whitespace-pre-wrap break-all text-xs text-emerald-400">{sampleOutput(item)}</pre>{item.explanation && <p className="text-xs text-slate-400">{item.explanation}</p>}</div>) : <p className="text-slate-400">No public sample cases are available.</p>}
        </div>
      </section>
      <div role="separator" aria-label="Resize problem and editor panels" aria-orientation="vertical" onPointerDown={startResize('columns')} className={`${focusMode ? 'hidden' : 'hidden lg:flex'} w-2 shrink-0 cursor-col-resize touch-none items-center justify-center`}><span className="h-12 w-1 rounded bg-slate-700"/></div>
      <section ref={rightRef} className="grid h-[730px] min-h-0 min-w-0 flex-1 lg:h-full" style={{ gridTemplateRows: testsCollapsed ? 'minmax(240px,1fr) 0px 42px' : `minmax(240px,1fr) 8px ${bottomHeight}px` }} aria-label="Coding workspace">
        <div className="min-h-0 min-w-0 flex flex-col">{previousDraft && <div className="flex items-center gap-3 bg-slate-800 px-3 py-1 text-xs text-slate-300">A draft from the previous template is preserved.<button type="button" className="text-ember-coral underline" onClick={() => setShowPreviousDraft(value => !value)}>{showPreviousDraft ? 'Hide previous draft' : 'View previous draft'}</button><button type="button" className="text-ember-coral underline" onClick={() => copyPublic(previousDraft)}>Copy previous draft</button></div>}{showPreviousDraft && <pre className="max-h-32 overflow-auto whitespace-pre-wrap bg-ember-elevated p-3 text-xs text-slate-300">{previousDraft}</pre>}<div className="min-h-0 min-w-0 flex-1"><CodeEditor value={code} onChange={change} onSave={save} onReset={reset} onRun={runCode} onSubmit={submitCode} runEnabled={canRun} submitEnabled={canSubmit} saveStatus={status} modelPath={`file:///codebench/${key.replaceAll(':','/')}/solution.cpp`}/></div></div>
        <div role="separator" aria-label="Resize test panel" aria-orientation="horizontal" onPointerDown={startResize('bottom')} className={`${testsCollapsed ? 'hidden' : 'flex'} cursor-row-resize touch-none items-center justify-center`}><span className="h-1 w-14 rounded bg-slate-700"/></div>
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-ember-border bg-ember-card">
          <div role="tablist" aria-label="Testing area" className="flex border-b border-ember-border bg-ember-elevated text-xs">{!testsCollapsed && [['tests','Test cases'],['custom','Custom input'],['output','Output']].map(([id,label]) => <button key={id} role="tab" aria-selected={bottomTab === id} onClick={() => { setBottomTab(id); if (id !== 'output') setInputMode(id === 'custom' ? 'custom' : 'samples'); }} className={`px-3 py-2 ${bottomTab === id ? 'border-b-2 border-ember-coral text-ember-coral' : 'text-slate-400'}`}>{label}</button>)}<button type="button" onClick={() => setTestsCollapsed(value => !value)} className="ml-auto px-3 py-2 text-slate-300 hover:bg-slate-800" title={testsCollapsed ? 'Expand test cases' : 'Collapse test cases'}>{testsCollapsed ? 'Show test cases' : 'Collapse'}</button></div>
          {!testsCollapsed && <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs text-slate-300">{bottomTab === 'tests' ? samples.length ? <><div className="mb-2 flex gap-2 overflow-x-auto">{samples.map((item,index) => <button key={item.test_case_id} onClick={() => setSampleIndex(index)} className={`rounded px-2 py-1 ${index === sampleIndex ? 'bg-ember-coral text-white' : 'bg-slate-800 text-slate-300'}`}>Case {index + 1}</button>)}</div><div className="grid gap-2 sm:grid-cols-2"><div className="rounded bg-ember-elevated p-2"><p className="mb-1 text-slate-500">Input</p><pre className="whitespace-pre-wrap break-all">{sampleInput(sample)}</pre><button type="button" onClick={() => copyPublic(sampleInput(sample))} className="mt-2 text-ember-coral" title="Copy public input">Copy Input</button><button type="button" onClick={() => { setCustomInput(sample.input_data); setCustomError(''); setInputMode('custom'); setBottomTab('custom'); }} className="ml-3 mt-2 text-ember-coral" title="Use this sample as custom input">Use as custom</button></div><div className="rounded bg-ember-elevated p-2"><p className="mb-1 text-slate-500">Expected output</p><pre className="whitespace-pre-wrap break-all text-emerald-400">{sampleOutput(sample)}</pre><button type="button" onClick={() => copyPublic(sampleOutput(sample))} className="mt-2 text-ember-coral" title="Copy public expected output">Copy Output</button></div></div>{(!userId || !runAvailable || !submitAvailable || problem.execution_mode !== 'function') && <p className="mt-2 text-amber-300">{problem.execution_mode !== 'function' ? 'Code execution is unavailable for this problem.' : !userId ? 'Sign in to run and submit code.' : 'Code execution is not configured yet.'}</p>}</> : <p className="text-slate-400">No public sample cases are available.</p> : bottomTab === 'custom' ? <label className="block h-full text-slate-400">Custom input<textarea value={customInput} onChange={event => { setCustomInput(event.target.value); setCustomError(''); }} spellCheck={false} placeholder="Enter raw input using this problem’s documented format" className="mt-2 h-24 w-full resize-none rounded border border-slate-700 bg-ember-elevated p-2 font-mono text-slate-200 outline-none focus:border-ember-coral"/>{customError && <span role="alert" className="mt-1 block text-amber-300">{customError}</span>}</label> : <div className="rounded bg-ember-elevated p-3 text-slate-300">{activeOutput === 'submit' ? <FormalResult submission={submission}/> : <RunResults run={run} samples={samples}/>}</div>}</div>}

        </div>
      </section>
    </div>
  </div>;
}
export const ProblemDetail = () => {
  const { slug } = useParams();
  const { user, isLoading: authLoading } = useAuth();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.problems.get(slug).then(result => { if (active) setProblem(result.data); })
      .catch(failure => { if (active) setError(failure.message || 'Problem unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);
  if (loading || authLoading) return <p className="mx-auto max-w-4xl px-4 py-16 text-slate-400">Loading coding workspace...</p>;
  if (error || !problem) return <div className="mx-auto max-w-4xl px-4 py-16 text-center"><AlertTriangle className="mx-auto text-rose-400"/><p className="mt-2 text-slate-300">{error || 'Problem unavailable.'}</p><Link to="/problems" className="mt-4 inline-block text-ember-coral">Back to problems</Link></div>;
  return <ProblemWorkspace key={`${user?.user_id ?? 'guest'}:${problem.problem_id}`} problem={problem} userId={user?.user_id ?? null}/>;
};
