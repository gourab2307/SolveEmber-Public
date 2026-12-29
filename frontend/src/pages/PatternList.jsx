import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Binary, BookOpen, GitBranch, Layers3, ListFilter, Network, RotateCcw, Search } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { filterPatterns, patternPercent, patternState } from '../utils/patternView';
import '../dashboard.css';

const iconFor = category => /tree/i.test(category) ? GitBranch : /graph/i.test(category) ? Network : /bit|math/i.test(category) ? Binary : Layers3;
const control = 'h-10 w-full rounded-lg border border-ember-border bg-ember-elevated px-3 text-sm text-ember-text outline-none focus:border-ember-coral';
export const PatternList = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const [patterns, setPatterns] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [progress, setProgress] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (isLoading) return;
    let active = true;
    setLoading(true);
    api.patterns.list().then(result => { if (active) { setPatterns(result.data || []); setCatalog(result.catalog); setError(''); } })
      .catch(failure => { if (active) setError(failure.message || 'Patterns are unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isLoading, isAuthenticated]);
  const categories = useMemo(() => [...new Set(patterns.map(item => item.category))].sort(), [patterns]);
  const visible = useMemo(() => filterPatterns(patterns, { search, category, progress: isAuthenticated ? progress : 'All' }), [patterns, search, category, progress, isAuthenticated]);
  const completed = patterns.filter(item => patternState(item) === 'Completed').length;
  const reset = () => { setSearch(''); setCategory(''); setProgress('All'); };
  return <div className="min-h-screen bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl space-y-5">
    <header><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">DSA Patterns</h1><p className="mt-1 text-sm text-ember-muted">Learn the techniques behind the problems.</p></header>
    <div className="grid grid-cols-2 gap-2 rounded-xl border border-ember-border bg-ember-card p-3 text-sm sm:grid-cols-4">{[['Patterns', catalog?.pattern_count ?? patterns.length], ['Categories', catalog?.category_count ?? categories.length], ['Unique mapped problems', catalog?.mapped_problem_count ?? '—'], ['Completed patterns', isAuthenticated ? completed : 'Sign in']].map(([label,value]) => <div key={label} className="min-w-0 px-2 py-1"><div className="text-xs text-ember-muted">{label}</div><div className="mt-0.5 text-lg font-semibold">{value}</div></div>)}</div>
    <div className="grid gap-2 rounded-xl border border-ember-border bg-ember-card p-3 sm:grid-cols-[minmax(200px,1fr)_minmax(150px,220px)_minmax(150px,200px)_auto]"><label className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-ember-muted"/><span className="sr-only">Search patterns</span><input className={`${control} pl-9`} placeholder="Search patterns" value={search} onChange={event => setSearch(event.target.value)}/></label><label><span className="sr-only">Category</span><select className={control} value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.map(value => <option key={value} value={value}>{value}</option>)}</select></label><label><span className="sr-only">Progress</span><select className={`${control} disabled:opacity-50`} value={progress} disabled={!isAuthenticated} onChange={event => setProgress(event.target.value)}>{['All','Not started','In progress','Completed'].map(value => <option key={value}>{value}</option>)}</select></label><button type="button" onClick={reset} className="inline-flex h-10 items-center justify-center gap-1 rounded-lg px-3 text-sm text-ember-coral hover:bg-ember-elevated"><RotateCcw size={14}/> Reset</button></div>
    {!isAuthenticated && <p className="text-xs text-ember-muted">Sign in to see personal progress.</p>}
    {loading ? <p role="status" className="py-12 text-center text-ember-muted">Loading patterns…</p> : error ? <p role="alert" className="py-12 text-center text-rose-300">{error}</p> : !visible.length ? <p className="rounded-xl border border-ember-border bg-ember-card py-12 text-center text-ember-muted"><ListFilter className="mx-auto mb-2"/>No patterns match these filters.</p> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visible.map(item => {
      const Icon = iconFor(item.category);
      const total = Number(item.total_questions) || 0;
      const solved = Number(item.solved_count) || 0;
      const state = patternState(item);
      const pct = patternPercent(item);
      return <article key={item.pattern_id} className="flex min-w-0 flex-col rounded-xl border border-ember-border bg-ember-card p-4 transition-colors hover:border-ember-coral/50"><div className="flex items-start gap-3"><Icon size={19} className="mt-0.5 shrink-0 text-ember-coral"/><div className="min-w-0"><h2 className="font-semibold text-white">{item.name}</h2><p className="mt-0.5 text-xs text-ember-muted">{item.category}</p></div></div><p className="mt-3 line-clamp-2 min-h-10 text-sm leading-5 text-ember-muted">{item.description}</p><div className="mt-3 flex flex-wrap gap-2 text-xs"><span className="text-emerald-400">{item.easy_count} Easy</span><span className="text-amber-400">{item.medium_count} Medium</span><span className="text-rose-400">{item.hard_count} Hard</span></div><div className="mt-auto pt-3"><div className="flex justify-between text-xs text-ember-muted"><span>{total ? isAuthenticated ? `${solved}/${total} solved` : `${total} problems` : 'No problems available'}</span><span>{isAuthenticated && total ? `${pct}%` : ''}</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ember-elevated"><div className="h-full rounded-full bg-ember-coral" style={{width:`${isAuthenticated ? pct : 0}%`}}/></div><Link to={`/patterns/${item.slug}`} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ember-elevated px-3 py-2 text-sm font-medium text-ember-text hover:bg-ember-coral hover:text-black">{!total ? 'View pattern' : !isAuthenticated || state === 'Not started' ? 'Start practice' : state === 'Completed' ? 'Review' : 'Continue practice'}<ArrowRight size={15}/></Link></div></article>;
    })}</div>}
  </div></div>;
};
export default PatternList;
