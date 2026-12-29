import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { formatPercentValue, progressPercent } from '../utils/resultPresentation';
import '../dashboard.css';

const colors = { Easy:'#42d99a', Medium:'#f8c939', Hard:'#ef6860' };
const panel = 'rounded-xl border border-ember-border bg-ember-card p-4';
export const UserProgress = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true; setStats(null);
    api.dashboard.getProgress().then(result => { if (active) { setStats(result.data); setError(''); } })
      .catch(failure => { if (active) setError(failure.message || 'Progress is unavailable.'); });
    return () => { active = false; };
  }, [user?.user_id]);
  if (error) return <p role="alert" className="min-h-screen bg-ember-bg p-10 text-center text-rose-400">{error}</p>;
  if (!stats) return <p role="status" className="min-h-screen bg-ember-bg p-10 text-center text-ember-muted">Loading your progress…</p>;
  const mine = stats.user_stats;
  const total = stats.total_available_problems;
  const percent = progressPercent(mine.solved_problems,total);
  return <div className="min-h-screen bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl space-y-4"><header><h1 className="text-2xl font-bold sm:text-3xl">My Progress</h1><p className="mt-1 text-sm text-ember-muted">Your SolveEmber problem solving activity</p></header>
    <div className="grid gap-3 md:grid-cols-[240px_minmax(0,1fr)]"><section className={`${panel} flex items-center gap-4 md:flex-col md:justify-center`}><div className="relative h-24 w-24 shrink-0 rounded-full" style={{background:`conic-gradient(#ff7043 ${percent}%,#34363b ${percent}% 100%)`}} role="img" aria-label={`${mine.solved_problems} of ${total} solved`}><div className="absolute inset-2 flex items-center justify-center rounded-full bg-ember-card text-lg font-bold">{formatPercentValue(percent)}</div></div><div className="text-sm md:text-center"><strong className="block text-xl">{mine.solved_problems} / {total}</strong><span className="text-ember-muted">problems solved</span></div></section><div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><div className={panel}><p className="text-xs text-ember-muted">Completed submissions</p><p className="mt-2 text-2xl font-semibold">{mine.total_submissions}</p></div><div className={panel}><p className="text-xs text-ember-muted">Acceptance rate</p><p className="mt-2 text-2xl font-semibold">{formatPercentValue(mine.success_rate_percentage)}</p></div><div className={panel}><p className="text-xs text-ember-muted">Attempted, unsolved</p><p className="mt-2 text-2xl font-semibold">{mine.attempted_unsolved}</p></div></div></div>
    <section className={panel}><h2 className="font-semibold">Difficulty breakdown</h2><div className="mt-3 grid gap-4 sm:grid-cols-3">{['Easy','Medium','Hard'].map(level => { const solved=mine.solved_by_difficulty[level] || 0, all=stats.difficulty_totals[level] || 0, pct=progressPercent(solved,all); return <div key={level}><div className="flex justify-between text-sm"><span style={{color:colors[level]}}>{level}</span><span>{solved} / {all} · {formatPercentValue(pct)}</span></div><div className="mt-2 h-2 rounded-full bg-ember-elevated"><div className="h-full rounded-full" style={{width:`${pct}%`,background:colors[level]}}/></div></div>; })}</div></section>
    <section className={panel}><h2 className="font-semibold">Topics</h2>{stats.topic_progress.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{stats.topic_progress.map(item => { const pct=progressPercent(item.solved,item.total); return <div key={item.topic}><div className="flex justify-between gap-2 text-sm"><span>{item.topic}</span><span className="text-ember-muted">{item.solved} / {item.total}</span></div><div className="mt-1 h-1.5 rounded-full bg-ember-elevated"><div className="h-full rounded-full bg-ember-coral" style={{width:`${pct}%`}}/></div></div>; })}</div> : <p className="mt-2 text-sm text-ember-muted">No topic progress available.</p>}</section>
    <div className="grid gap-3 lg:grid-cols-2"><section className={panel}><h2 className="font-semibold">Solved problems</h2>{stats.solved_problems.length ? <ul className="mt-3 divide-y divide-ember-border">{stats.solved_problems.map(item => <li key={item.problem_id} className="flex items-center justify-between gap-2 py-2 text-sm"><Link to={`/problems/${item.slug}`} className="min-w-0 hover:text-ember-coral">{item.problem_id}. {item.title}</Link><DifficultyBadge difficulty={item.difficulty}/></li>)}</ul> : <p className="mt-2 text-sm text-ember-muted">No solved problems yet.</p>}</section><section className={panel}><h2 className="font-semibold">Attempted but unsolved</h2>{stats.attempted_problems.length ? <ul className="mt-3 divide-y divide-ember-border">{stats.attempted_problems.map(item => <li key={item.problem_id} className="flex items-center justify-between gap-2 py-2 text-sm"><Link to={`/problems/${item.slug}`} className="min-w-0 hover:text-ember-coral">{item.problem_id}. {item.title}</Link><Link to={`/problems/${item.slug}`} className="shrink-0 text-xs text-ember-coral hover:underline">Retry</Link></li>)}</ul> : <p className="mt-2 text-sm text-ember-muted">No unfinished attempts.</p>}</section></div>
  </div></div>;
};
