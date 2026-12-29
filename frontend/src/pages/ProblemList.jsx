import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Circle, RotateCcw, Search, Shuffle } from 'lucide-react';
import { api } from '../services/api';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { useAuth } from '../context/AuthContext';
import { dayInKolkata, formatDashboardTimestamp } from '../utils/dashboardData';
import { dailyProblem, filterProblems, pageSize } from '../utils/problemExplorer';
import '../dashboard.css';

const levelColors = { Easy: '#42D99A', Medium: '#F8C939', Hard: '#ef6860' };
const control = 'min-h-10 rounded-lg border border-ember-border bg-ember-elevated px-3 text-sm text-ember-text outline-none focus:border-ember-coral';

export const ProblemList = () => {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const [problems, setProblems] = useState([]);
  const [recent, setRecent] = useState([]);
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [topic, setTopic] = useState('');
  const [status, setStatus] = useState('');
  const [hideSolved, setHideSolved] = useState(false);
  const [hideTopics, setHideTopics] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (isLoading) return;
    let active = true;
    setLoading(true); setError('');
    api.problems.list().then(result => { if (active) setProblems(result.data ?? []); })
      .catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setLoading(false); });
    if (user) api.dashboard.getStats().then(result => { if (active) setRecent(result.data?.recent_submissions ?? []); })
      .catch(() => { if (active) setRecent([]); });
    else setRecent([]);
    return () => { active = false; };
  }, [isLoading, user?.id]);
  useEffect(() => { setPage(1); }, [search, difficulty, topic, status, hideSolved]);
  const topics = useMemo(() => [...new Set(problems.map(item => item.topic).filter(Boolean))].sort(), [problems]);
  const filtered = useMemo(() => filterProblems(problems, { search, difficulty, topic, status: user ? status : '', hideSolved: Boolean(user && hideSolved) }),
    [problems, search, difficulty, topic, status, hideSolved, user]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const solved = problems.filter(item => item.is_solved).length;
  const progress = problems.length ? solved / problems.length * 100 : 0;
  const difficultyCounts = ['Easy','Medium','Hard'].map(level => ({ level,
    total: problems.filter(item => item.difficulty === level).length,
    solved: problems.filter(item => item.difficulty === level && item.is_solved).length }));
  const challenge = dailyProblem(problems, dayInKolkata());
  const reset = () => { setSearch(''); setDifficulty(''); setTopic(''); setStatus(''); setHideSolved(false); setHideTopics(false); setPage(1); };
  const random = () => {
    const choices = user ? problems.filter(item => !item.is_solved) : problems;
    if (choices.length) navigate(`/problems/${choices[Math.floor(Math.random() * choices.length)].slug}`);
  };
  const recentlyAttempted = recent.filter((item,index) => recent.findIndex(other => other.problem_id === item.problem_id) === index).slice(0, 4);
  return <div className="se-dashboard min-h-screen min-w-0 bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-7"><div className="mx-auto max-w-[1560px]">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-bold tracking-tight">Problems</h1><p className="mt-1 text-sm text-ember-muted">{problems.length} coding problems · C++17 practice</p></div><button type="button" onClick={random} disabled={!problems.length || Boolean(user && solved === problems.length)} className="se-dash-cta inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"><Shuffle size={16}/>{user ? 'Random unsolved' : 'Random problem'}</button></div>
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(260px,1fr)]">
      <section className="min-w-0"><div className="rounded-xl border border-ember-border bg-ember-card p-3 sm:p-4"><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(180px,1.4fr)_repeat(3,minmax(120px,1fr))]"><label className="relative"><Search size={17} className="pointer-events-none absolute left-3 top-3 text-ember-muted"/><span className="sr-only">Search by problem ID or title</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search ID or title" className={`${control} w-full pl-9`}/></label><label><span className="sr-only">Difficulty</span><select value={difficulty} onChange={event => setDifficulty(event.target.value)} className={`${control} w-full`}><option value="">All difficulties</option>{['Easy','Medium','Hard'].map(value => <option key={value}>{value}</option>)}</select></label><label><span className="sr-only">Topic</span><select value={topic} onChange={event => setTopic(event.target.value)} className={`${control} w-full`}><option value="">All topics</option>{topics.map(value => <option key={value}>{value}</option>)}</select></label><label><span className="sr-only">Status</span><select value={status} onChange={event => setStatus(event.target.value)} disabled={!user} className={`${control} w-full disabled:opacity-50`}><option value="">All statuses</option><option value="solved">Solved</option><option value="attempted">Attempted</option><option value="unattempted">Unattempted</option></select></label></div><div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ember-muted"><label className="inline-flex items-center gap-2"><input type="checkbox" checked={hideSolved} disabled={!user} onChange={event => setHideSolved(event.target.checked)} className="accent-[#ff7043] disabled:opacity-50"/>Hide solved</label><label className="inline-flex items-center gap-2"><input type="checkbox" checked={hideTopics} onChange={event => setHideTopics(event.target.checked)} className="accent-[#ff7043]"/>Hide topic tags</label><button type="button" onClick={reset} className="ml-auto inline-flex items-center gap-1 text-ember-coral hover:text-ember-amber"><RotateCcw size={13}/> Reset filters</button></div>{!user && <p className="mt-2 text-xs text-ember-muted">Sign in to filter by your SolveEmber progress.</p>}</div>
        <div className="mt-3 overflow-hidden rounded-xl border border-ember-border bg-ember-card">{loading ? <p role="status" className="p-10 text-center text-sm text-ember-muted">Loading problems…</p> : error ? <p role="alert" className="p-10 text-center text-sm text-rose-300">{error}</p> : !visible.length ? <p className="p-10 text-center text-sm text-ember-muted">No problems match these filters.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="border-b border-ember-border bg-ember-elevated text-xs text-ember-muted"><tr><th className="w-16 px-4 py-3 text-center">Status</th><th className="px-3 py-3">Problem</th><th className="px-3 py-3">Difficulty</th>{!hideTopics && <th className="px-3 py-3">Topic</th>}<th className="px-3 py-3 text-right">Acceptance</th></tr></thead><tbody className="divide-y divide-ember-border">{visible.map(problem => <tr key={problem.problem_id} className="transition-colors hover:bg-ember-elevated/70"><td className="px-4 py-3 text-center">{problem.is_solved ? <Check size={17} className="mx-auto text-emerald-400" aria-label="Solved"/> : problem.user_attempts > 0 ? <Circle size={11} fill="currentColor" className="mx-auto text-amber-400" aria-label="Attempted"/> : <Circle size={11} className="mx-auto text-ember-muted" aria-label={user ? 'Unattempted' : 'Sign in for status'}/>}</td><td className="px-3 py-3"><Link to={`/problems/${problem.slug}`} className="font-medium text-ember-text hover:text-ember-coral"><span className="mr-2 text-ember-muted">{problem.problem_id}.</span>{problem.title}</Link></td><td className="px-3 py-3"><DifficultyBadge difficulty={problem.difficulty}/></td>{!hideTopics && <td className="px-3 py-3 text-xs text-ember-muted">{problem.topic}</td>}<td className="px-3 py-3 text-right text-xs text-ember-muted">{problem.acceptance_rate == null ? '—' : `${Number(problem.acceptance_rate).toFixed(1)}%`}</td></tr>)}</tbody></table></div>}</div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ember-muted"><span>{filtered.length ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filtered.length)} of ${filtered.length}` : '0 results'}</span><div className="flex items-center gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)} className="rounded-lg border border-ember-border px-3 py-1.5 disabled:opacity-40">Previous</button><span>{page} / {pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage(value => value + 1)} className="rounded-lg border border-ember-border px-3 py-1.5 disabled:opacity-40">Next</button></div></div>
      </section>
      <aside className="min-w-0 space-y-4"><section className="rounded-xl border border-ember-border bg-ember-card p-5"><h2 className="font-semibold">Your progress</h2>{user ? <><div className="mt-4 flex items-center gap-4"><div className="relative h-24 w-24 shrink-0 rounded-full" style={{background:`conic-gradient(#ff7043 ${progress}%, #34363b ${progress}% 100%)`}} role="img" aria-label={`${solved} of ${problems.length} problems solved`}><div className="absolute inset-2 flex items-center justify-center rounded-full bg-ember-card text-lg font-bold">{progress.toFixed(1)}%</div></div><p className="text-sm"><strong className="block text-2xl">{solved} / {problems.length}</strong><span className="text-ember-muted">problems solved</span></p></div><div className="mt-5 space-y-3">{difficultyCounts.map(item => <div key={item.level}><div className="flex justify-between text-xs"><span style={{color:levelColors[item.level]}}>{item.level}</span><span>{item.solved} / {item.total}</span></div><div className="mt-1 h-1.5 rounded-full bg-ember-elevated"><div className="h-full rounded-full" style={{width:`${item.total ? item.solved / item.total * 100 : 0}%`,backgroundColor:levelColors[item.level]}}/></div></div>)}</div></> : <p className="mt-3 text-sm text-ember-muted">Sign in to see your SolveEmber progress.</p>}</section>
        <section className="rounded-xl border border-ember-border bg-ember-card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-ember-coral">Daily challenge</p>{challenge ? <><Link to={`/problems/${challenge.slug}`} className="mt-2 block font-semibold hover:text-ember-coral">{challenge.problem_id}. {challenge.title}</Link><p className="mt-1 text-xs text-ember-muted">{challenge.difficulty} · {challenge.topic}</p><p className="mt-3 text-xs text-ember-muted">Selected from the catalog for {dayInKolkata()}.</p></> : <p className="mt-2 text-sm text-ember-muted">Loading today’s problem…</p>}</section>
        {user && <section className="rounded-xl border border-ember-border bg-ember-card p-5"><h2 className="font-semibold">Recently attempted</h2>{recentlyAttempted.length ? <ul className="mt-2 divide-y divide-ember-border">{recentlyAttempted.map(item => <li key={item.problem_id} className="py-2"><Link to={`/problems/${item.problem_slug}`} className="text-sm hover:text-ember-coral">{item.problem_title}</Link><p className="text-xs text-ember-muted">{item.status} · {formatDashboardTimestamp(item.submitted_at)}</p></li>)}</ul> : <p className="mt-2 text-sm text-ember-muted">Your recent submissions will appear here.</p>}</section>}
      </aside>
    </div>
  </div></div>;
};
