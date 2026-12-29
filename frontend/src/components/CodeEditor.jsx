import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Check, Copy, Expand, Minimize, RotateCcw, Save, Settings2, Terminal } from 'lucide-react';
import { browserStorage, readPreferences, writePreferences } from '../utils/workspacePreferences';

const MonacoCodeInput = lazy(() => import('./MonacoCodeInput.jsx'));
export const CodeEditor = ({ value, onChange, onSave, onReset, onRun, onSubmit, runEnabled, submitEnabled, saveStatus, modelPath }) => {
  const [preferences, setPreferences] = useState(() => readPreferences(browserStorage()));
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  useEffect(() => { const { fontSize, theme, tabSize, wordWrap, minimap } = preferences; writePreferences(browserStorage(), { fontSize, theme, tabSize, wordWrap, minimap }); }, [preferences]);
  const setting = (name, value) => setPreferences(current => ({ ...current, [name]: value }));
  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = event => { if (event.key === 'Escape') setFullscreen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setCopyError(false); window.setTimeout(() => setCopied(false), 2000); }
    catch { setCopyError(true); }
  };
  return <div className={`flex min-h-0 min-w-0 flex-col overflow-visible rounded-xl border border-ember-border bg-ember-card ${fullscreen ? 'fixed inset-2 z-50 sm:inset-4' : 'h-full'}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ember-border bg-ember-elevated px-3 py-2 text-xs">
      <div className="flex items-center gap-2 text-slate-300"><Terminal size={16} className="text-ember-coral"/><strong>solution.cpp</strong><span className="rounded bg-ember-card px-2 py-0.5 text-ember-coral">C++17</span><span className="text-slate-500" role="status">{saveStatus}</span></div>
      <div className="flex items-center gap-1 text-slate-300">
        <button type="button" onClick={onSave} className="rounded p-1.5 hover:bg-ember-card" title="Save draft (Cmd/Ctrl+S)" aria-label="Save draft"><Save size={16}/></button>
        <button type="button" onClick={copy} className="flex items-center gap-1 rounded px-2 py-1 hover:bg-ember-card" title="Copy code">{copied ? <Check size={16}/> : <Copy size={16}/>}<span className="sr-only">{copied ? 'Copied' : copyError ? 'Copy failed' : 'Copy code'}</span></button>
        <button type="button" onClick={onReset} className="flex items-center gap-1 rounded px-2 py-1 hover:bg-ember-card" title="Reset to starter code"><RotateCcw size={16}/><span className="sr-only">Reset</span></button>
        <details className="relative"><summary className="flex cursor-pointer list-none items-center gap-1 rounded px-2 py-1 hover:bg-ember-card"><Settings2 size={16}/><span className="sr-only">Settings</span></summary><div className="absolute right-0 z-20 mt-2 w-52 space-y-3 rounded-lg border border-slate-700 bg-slate-900 p-3 shadow-xl"><label className="block">Font size: {preferences.fontSize}px<input type="range" min="12" max="24" value={preferences.fontSize} onChange={event => setting('fontSize', Number(event.target.value))} className="mt-2 w-full"/></label><label className="block">Editor theme<select value={preferences.theme} onChange={event => setting('theme', event.target.value)} className="mt-1 w-full rounded bg-ember-card p-1"><option value="vs-dark">Dark</option><option value="vs">Light</option></select></label><label className="block">Tab size<select value={preferences.tabSize} onChange={event => setting('tabSize', Number(event.target.value))} className="mt-1 w-full rounded bg-ember-card p-1">{[2,4,8].map(size => <option key={size} value={size}>{size} spaces</option>)}</select></label><label className="flex items-center gap-2"><input type="checkbox" checked={preferences.wordWrap} onChange={event => setting('wordWrap', event.target.checked)}/> Word wrap</label><label className="flex items-center gap-2"><input type="checkbox" checked={preferences.minimap} onChange={event => setting('minimap', event.target.checked)}/> Minimap</label><p className="text-slate-500">Line numbers, folding and bracket highlighting are enabled. Snippets assist editing; full IntelliSense is unavailable.</p></div></details>
        <button type="button" onClick={() => setFullscreen(current => !current)} className="rounded p-1.5 hover:bg-ember-card" title={fullscreen ? 'Exit fullscreen (Escape)' : 'Fullscreen'}>{fullscreen ? <Minimize size={16}/> : <Expand size={16}/>}</button>
      </div>
    </div>
    <div className="min-h-0 min-w-0 flex-1"><Suspense fallback={<div className="p-4 text-sm text-slate-400">Loading local code editor...</div>}><MonacoCodeInput value={value} onChange={onChange} onSave={() => saveRef.current?.()} onRun={onRun} onSubmit={onSubmit} runEnabled={runEnabled} submitEnabled={submitEnabled} preferences={preferences} onEscape={() => setFullscreen(false)} modelPath={modelPath}/></Suspense></div>
  </div>;
};
