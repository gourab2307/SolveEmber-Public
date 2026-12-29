import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, RotateCcw, Search } from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { useAuth } from '../context/AuthContext';
import { formatMemoryKb, formatRuntimeMs } from '../utils/resultPresentation';
import { formatDashboardTimestamp } from '../utils/dashboardData';
import '../dashboard.css';

const pageSize = 20;
const control = 'h-10 w-full rounded-lg border border-ember-border bg-ember-elevated px-3 text-sm text-ember-text outline-none focus:border-ember-coral';
export const SubmissionHistory = () => {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [verdict, setVerdict] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true);
    api.submissions.myHistory(100).then(result => { if (active) { setSubmissions(result.data || []); setError(''); } })
      .catch(failure => { if (active) setError(failure.message || 'Submission history is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.user_id, refresh]);
  useEffect(() => { setPage(1); }, [search, verdict, difficulty]);
  const verdicts = [...new Set(submissions.map(item => item.status).filter(Boolean))].sort();
  const visible = useMemo(() => submissions.filter(item => (!search || `${item.problem_id} ${item.problem_title}`.toLowerCase().includes(search.trim().toLowerCase())) && (!verdict || item.status === verdict) && (!difficulty || item.difficulty === difficulty)), [submissions, search, verdict, difficulty]);
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  return <div className="min-h-screen bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl space-y-4"><header className="flex items-center justify-between gap-3"><div><h1 className="text-2xl font-bold sm:text-3xl">Submissions</h1><p className="mt-1 text-sm text-ember-muted">Your latest {submissions.length} submission{`${submissions.length === 1 ? '' : 's'}`} · newest first</p></div><button type="button" onClick={() => setRefresh(value => value+1)} className="rounded-lg border border-ember-border bg-ember-card px-3 py-2 text-sm hover:border-ember-coral">Refresh</button></header>
    <div className="grid gap-2 rounded-xl border border-ember-border bg-ember-card p-3 sm:grid-cols-[minmax(180px,1fr)_170px_160px_auto]"><label className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-ember-muted"/><span className="sr-only">Search by problem ID or name</span><input className={`${control} pl-9`} placeholder="Search ID or problem" value={search} onChange={event => setSearch(event.target.value)}/></label><label><span className="sr-only">Verdict</span><select className={control} value={verdict} onChange={event => setVerdict(event.target.value)}><option value="">All verdicts</option>{verdicts.map(value => <option key={value}>{value}</option>)}</select></label><label><span className="sr-only">Difficulty</span><select className={control} value={difficulty} onChange={event => setDifficulty(event.target.value)}><option value="">All difficulties</option>{['Easy','Medium','Hard'].map(value => <option key={value}>{value}</option>)}</select></label><button type="button" onClick={() => { setSearch(''); setVerdict(''); setDifficulty(''); }} className="inline-flex h-10 items-center justify-center gap-1 px-3 text-sm text-ember-coral hover:bg-ember-elevated"><RotateCcw size={14}/> Reset</button></div>
    <section className="overflow-hidden rounded-xl border border-ember-border bg-ember-card">{loading ? <p role="status" className="p-10 text-center text-ember-muted">Loading submissions…</p> : error ? <p role="alert" className="p-10 text-center text-rose-400">{error}</p> : !submissions.length ? <p className="p-10 text-center text-ember-muted">No submissions yet. <Link to="/problems" className="text-ember-coral">Browse problems</Link></p> : !visible.length ? <p className="p-10 text-center text-ember-muted">No submissions match these filters.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="border-b border-ember-border bg-ember-elevated text-xs text-ember-muted"><tr>{['ID','Problem','Verdict','Runtime','Memory','Tests passed','Submitted','Details'].map(label => <th key={label} className="px-3 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-ember-border">{visible.slice((page-1)*pageSize,page*pageSize).map(item => <tr key={item.submission_id} className="hover:bg-ember-elevated/70"><td className="px-3 py-3 font-mono text-xs text-ember-muted">#{item.submission_id}</td><td className="px-3 py-3"><Link to={`/problems/${item.problem_slug}`} className="font-medium hover:text-ember-coral">{item.problem_title}</Link>{item.difficulty && <span className="ml-2 inline-block"><DifficultyBadge difficulty={item.difficulty}/></span>}</td><td className="px-3 py-3"><StatusBadge status={item.status} size="sm"/></td><td className="px-3 py-3 whitespace-nowrap text-xs">{formatRuntimeMs(item.execution_time_ms)}</td><td className="px-3 py-3 text-xs">{formatMemoryKb(item.memory_usage_kb)}</td><td className="px-3 py-3 text-xs">{item.passed_test_cases} / {item.total_test_cases}</td><td className="px-3 py-3 whitespace-nowrap text-xs text-ember-muted">{formatDashboardTimestamp(item.submitted_at)}</td><td className="px-3 py-3"><Link to={`/submissions/${item.submission_id}`} className="inline-flex items-center gap-1 text-xs text-ember-coral hover:underline"><Eye size={14}/> View</Link></td></tr>)}</tbody></table></div>}{!loading && !error && pages > 1 && <div className="flex items-center justify-between border-t border-ember-border px-4 py-3 text-sm"><span className="text-ember-muted">Page {page} of {pages}{submissions.length === 100 ? ' · latest 100 shown' : ''}</span><div className="flex gap-2"><button type="button" disabled={page===1} onClick={() => setPage(page-1)} className="rounded border border-ember-border px-3 py-1 disabled:opacity-40">Previous</button><button type="button" disabled={page===pages} onClick={() => setPage(page+1)} className="rounded border border-ember-border px-3 py-1 disabled:opacity-40">Next</button></div></div>}</section>
  </div></div>;
};
