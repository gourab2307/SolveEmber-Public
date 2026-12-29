import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Circle, Search } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { patternPercent } from '../utils/patternView';
import '../dashboard.css';

const pageSize = 20;
const control = 'h-10 w-full rounded-lg border border-ember-border bg-ember-elevated px-3 text-sm text-ember-text outline-none focus:border-ember-coral';
export const PatternDetail = () => {
  const { slug } = useParams();
  const { isAuthenticated, isLoading } = useAuth();
  const [pattern, setPattern] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [hideSolved, setHideSolved] = useState(false);
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (isLoading) return;
    let active = true;
    setLoading(true);
    api.patterns.get(slug).then(result => { if (active) { setPattern(result.data); setError(''); } })
      .catch(failure => { if (active) setError(failure.message || 'Pattern unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug, isLoading, isAuthenticated]);
  useEffect(() => { setPage(1); }, [search, difficulty, hideSolved, slug]);
  const problems = pattern?.questions || [];
  const visible = useMemo(() => problems.filter(item => (!search || `${item.problem_id} ${item.title}`.toLowerCase().includes(search.trim().toLowerCase())) && (!difficulty || item.difficulty === difficulty) && (!isAuthenticated || !hideSolved || !item.is_solved)), [problems, search, difficulty, hideSolved, isAuthenticated]);
  if (loading) return <p role="status" className="min-h-screen bg-ember-bg p-10 text-center text-ember-muted">Loading pattern…</p>;
  if (error || !pattern) return <div className="min-h-screen bg-ember-bg p-10 text-center text-ember-text"><p role="alert">{error || 'Pattern unavailable.'}</p><Link to="/patterns" className="mt-3 inline-block text-ember-coral">Back to Patterns</Link></div>;
  const total = problems.length;
  const solved = problems.filter(item => item.is_solved).length;
  const pct = patternPercent({ total_questions: total, solved_count: solved });
  const next = problems.find(item => !item.is_solved);
  const difficultyCounts = ['Easy','Medium','Hard'].map(level => ({ level, count:problems.filter(item => item.difficulty === level).length }));
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  return <div className="min-h-screen bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl space-y-4">
    <Link to="/patterns" className="inline-flex items-center gap-1 text-sm text-ember-muted hover:text-ember-coral"><ArrowLeft size={16}/> Back to Patterns</Link>
    <section className="rounded-xl border border-ember-border bg-ember-card p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><span className="text-xs font-medium text-ember-coral">{pattern.category}</span><h1 className="mt-1 text-2xl font-bold tracking-tight text-white">{pattern.name}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-ember-muted">{pattern.description}</p></div>{isAuthenticated && next && <Link to={`/problems/${next.slug}`} className="inline-flex items-center gap-2 rounded-lg bg-ember-coral px-3 py-2 text-sm font-semibold text-black hover:brightness-110">Continue practice<ArrowRight size={15}/></Link>}</div>
      {pattern.learning_guidance && <div className="mt-4 border-t border-ember-border pt-3"><h2 className="text-sm font-semibold">When to use this pattern</h2><p className="mt-1 max-w-4xl whitespace-pre-wrap text-sm leading-6 text-ember-muted">{pattern.learning_guidance}</p></div>}
      <div className="mt-4 grid gap-4 border-t border-ember-border pt-4 sm:grid-cols-[minmax(200px,1fr)_minmax(220px,1fr)]"><div><div className="flex justify-between text-xs text-ember-muted"><span>{isAuthenticated ? `${solved} / ${total} solved` : `${total} mapped problems`}</span><span>{isAuthenticated && total ? `${pct}%` : ''}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-ember-elevated"><div className="h-full bg-ember-coral" style={{width:`${isAuthenticated ? pct : 0}%`}}/></div>{!total && <p className="mt-2 text-xs text-ember-muted">No problems available</p>}</div><div className="flex flex-wrap items-center gap-4 text-xs">{difficultyCounts.map(item => <span key={item.level} className={item.level === 'Easy' ? 'text-emerald-400' : item.level === 'Medium' ? 'text-amber-400' : 'text-rose-400'}>{item.level} <strong>{item.count}</strong></span>)}</div></div>
    </section>
    <section className="overflow-hidden rounded-xl border border-ember-border bg-ember-card"><div className="flex flex-wrap items-center gap-3 border-b border-ember-border p-3"><h2 className="mr-auto font-semibold">Practice problems <span className="text-ember-muted">({total})</span></h2><label className="relative w-full sm:w-64"><Search size={15} className="pointer-events-none absolute left-3 top-3 text-ember-muted"/><span className="sr-only">Search by ID or title</span><input className={`${control} pl-9`} placeholder="Search ID or title" value={search} onChange={event => setSearch(event.target.value)}/></label><label className="w-full sm:w-36"><span className="sr-only">Difficulty</span><select className={control} value={difficulty} onChange={event => setDifficulty(event.target.value)}><option value="">All difficulties</option>{['Easy','Medium','Hard'].map(level => <option key={level}>{level}</option>)}</select></label><label className="inline-flex items-center gap-2 text-xs text-ember-muted"><input type="checkbox" checked={hideSolved} disabled={!isAuthenticated} onChange={event => setHideSolved(event.target.checked)} className="accent-[#ff7043] disabled:opacity-50"/>Hide solved</label></div>
      {!visible.length ? <p className="p-8 text-center text-sm text-ember-muted">{total ? 'No problems match these filters.' : 'No problems available'}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[500px] text-left text-sm"><thead className="border-b border-ember-border bg-ember-elevated text-xs text-ember-muted"><tr><th className="w-16 px-4 py-3 text-center">Status</th><th className="px-3 py-3">Problem</th><th className="px-3 py-3">Difficulty</th><th className="px-3 py-3">Topic</th></tr></thead><tbody className="divide-y divide-ember-border">{visible.slice((page - 1) * pageSize, page * pageSize).map(item => <tr key={item.problem_id} className="hover:bg-ember-elevated/70"><td className="px-4 py-3 text-center">{item.is_solved ? <Check size={17} className="mx-auto text-emerald-400" aria-label="Solved"/> : <Circle size={12} className="mx-auto text-ember-muted" aria-label="Unsolved"/>}</td><td className="px-3 py-3"><Link to={`/problems/${item.slug}`} className="font-medium text-ember-text hover:text-ember-coral"><span className="mr-2 text-ember-muted">{item.problem_id}.</span>{item.title}</Link></td><td className="px-3 py-3"><DifficultyBadge difficulty={item.difficulty}/></td><td className="px-3 py-3 text-xs text-ember-muted">{item.topic}</td></tr>)}</tbody></table></div>}
      {pages > 1 && <div className="flex items-center justify-between border-t border-ember-border px-4 py-3 text-sm"><span className="text-ember-muted">Page {page} of {pages}</span><div className="flex gap-2"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="rounded border border-ember-border px-3 py-1 disabled:opacity-40">Previous</button><button type="button" disabled={page === pages} onClick={() => setPage(page + 1)} className="rounded border border-ember-border px-3 py-1 disabled:opacity-40">Next</button></div></div>}
    </section>
  </div></div>;
};
