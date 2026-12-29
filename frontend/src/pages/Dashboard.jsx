import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Code2, Flame, Trophy } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DashboardActivity } from '../components/DashboardActivity';
import { formatDashboardDate, dayInKolkata } from '../utils/dashboardData';
import { buildUnifiedActivity } from '../utils/unifiedActivity';
import { formatPercentValue, plural, progressPercent } from '../utils/resultPresentation';
import '../dashboard.css';

export const Dashboard = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [leethubRevision, setLeethubRevision] = useState(0);
  const [sources, setSources] = useState({ leetcode: null, github: null, calendar: null, errors: [], loading: true });
  useEffect(() => {
    if (isLoading) return;
    setSources({ leetcode: null, github: null, calendar: null, errors: [], loading: Boolean(isAuthenticated) });
    if (!isAuthenticated) return;
    let active = true;
    Promise.allSettled([api.dashboard.leetcode(), api.dashboard.github(), api.development.calendar(null)])
      .then(results => { if (active) setSources({
        leetcode: results[0].status === 'fulfilled' ? results[0].value.data : null,
        github: results[1].status === 'fulfilled' ? results[1].value.data : null,
        calendar: results[2].status === 'fulfilled' ? results[2].value.data : null,
        errors: results.map((result,index) => result.status === 'rejected' && result.reason?.status !== 404 ? ['LeetCode','tracked GitHub','official GitHub'][index] : null).filter(Boolean),
        loading: false,
      }); });
    return () => { active = false; };
  }, [isLoading, isAuthenticated, user?.id]);
  useEffect(() => {
    if (!leethubRevision || !isAuthenticated) return;
    let active = true;
    api.dashboard.leetcode().then(result => { if (active) setSources(value => ({ ...value, leetcode: result.data })); }).catch(() => {});
    return () => { active = false; };
  }, [leethubRevision, isAuthenticated]);
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const key = `solveember-leethub-auto-${user.id}`;
    try {
      if (Date.now() - Number(sessionStorage.getItem(key)) < 15 * 60 * 1000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch { /* Storage can be unavailable; the server still checks freshness. */ }
    let active = true;
    api.connections.syncDue().then(async result => {
      if (!result.data?.started) return;
      for (let attempt = 0; active && attempt < 90; attempt++) {
        const status = (await api.connections.syncStatus()).data;
        if (!status.repositories?.some(repo => repo.sync_status === 'running')) {
          if (active) setLeethubRevision(value => value + 1);
          break;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [isAuthenticated, user?.id]);
  useEffect(() => {
    if (isLoading) return;
    let active = true;
    setLoading(true);
    setError('');
    api.dashboard.getStats().then(result => { if (active) setStats(result.data); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isLoading, user, revision]);
  const name = user?.name?.trim().split(/\s+/)[0] || 'coder';
  const activity = stats?.activity;
  const mine = stats?.user_stats;
  const combined = useMemo(() => buildUnifiedActivity(stats, sources.leetcode, sources.github, sources.calendar, dayInKolkata()),
    [stats, sources.leetcode, sources.github, sources.calendar]);
  const values = stats && [
    { label: 'Unique problems solved', value: `≥ ${combined.problemLowerBound}`, Icon: Code2,
      scope: sources.loading ? 'Other platforms loading' : `${combined.nativeSolved} SolveEmber · ${combined.leetcodeSolved} LeetCode; overlap unverified` },
    { label: 'Active days', value: combined.activeDays, Icon: CalendarDays, scope: 'Union of available sources · last 12 months' },
    { label: 'Current streak', value: combined.currentStreak, Icon: Flame, days: true, scope: 'Union of available source dates' },
    { label: 'Longest streak', value: combined.longestStreak, Icon: Trophy, days: true, scope: 'Union · last 12 months' },
  ];
  return <div className="se-dashboard min-h-screen w-full min-w-0 bg-ember-bg text-ember-text"><div className="mx-auto w-full max-w-[1560px] px-4 pb-8 pt-6 sm:px-6 lg:px-7">
    <header className="se-dash-hero relative flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-xl pb-5"><div className="relative z-10"><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{isAuthenticated ? `Welcome back, ${name}` : 'Welcome to SolveEmber'}</h1><p className="mt-1 text-sm text-ember-muted sm:text-base">{formatDashboardDate()}</p></div><Link to="/problems" className="se-dash-cta relative z-10 inline-flex items-center gap-2 rounded-xl px-5 py-3 font-semibold">Continue practice <ArrowRight size={18}/></Link></header>
    {loading || isLoading ? <div className="se-dash-card p-8 text-ember-muted" role="status">Loading dashboard…</div> : error || !stats ? <div className="se-dash-card p-8" role="alert"><h2 className="text-lg font-semibold">Could not load your dashboard</h2><p className="mt-2 text-sm text-ember-muted">{error || 'Please try again.'}</p><button type="button" onClick={() => setRevision(value => value + 1)} className="se-dash-cta mt-5 rounded-lg px-4 py-2 font-semibold">Retry</button></div> : !isAuthenticated ? <div className="se-dash-card p-6 sm:p-8"><h2 className="text-2xl font-bold">Start your practice journey</h2><p className="mt-2 text-ember-muted">Explore {stats.total_available_problems} problems across Easy, Medium and Hard. Sign in to track your own activity and progress.</p><div className="mt-5 flex flex-wrap gap-3"><Link to="/login" className="se-dash-cta rounded-lg px-5 py-2.5 font-semibold">Sign in</Link><Link to="/register" className="rounded-lg border border-ember-border px-5 py-2.5 font-semibold hover:border-ember-coral">Create account</Link></div></div> : <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{values.map(({label,value,Icon,days,scope}) => <div key={label} className="se-dash-card flex min-h-24 items-start gap-4 p-5"><Icon className="mt-1 shrink-0 text-ember-coral" size={25}/><div className="min-w-0"><p className="text-sm text-ember-muted">{label}</p><strong className="mt-1 block text-3xl leading-none">{value}{days && <span className="ml-1 text-base font-medium">{plural(value,'day')}</span>}</strong><p className="mt-2 text-xs text-ember-muted">{scope}</p></div></div>)}</div>
      <div className="mt-4"><DashboardActivity activity={activity} native={stats} leetcode={sources.leetcode} github={sources.github} calendar={sources.calendar} sourceErrors={sources.errors} leethubRevision={leethubRevision} onSourceUpdate={(name,data) => setSources(value => ({ ...value, [name]: data }))}/></div>
      <section className="se-dash-card mt-4 p-5 sm:p-6"><h2 className="text-xl font-bold sm:text-2xl">Up next</h2>{stats.suggested_problems?.length ? <><p className="mt-4 text-xs text-ember-coral">{stats.suggested_problems[0].topic || stats.suggested_problems[0].difficulty}</p><h3 className="mt-1 text-lg font-semibold">{stats.suggested_problems[0].title}</h3><p className="mt-2 text-sm text-ember-muted">{stats.suggested_problems[0].difficulty} · {mine.attempted_unsolved} attempted {plural(mine.attempted_unsolved,'problem')} still unsolved</p><Link to={`/problems/${stats.suggested_problems[0].slug}`} className="se-dash-cta mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 font-semibold">Practice <ArrowRight size={16}/></Link></> : <><p className="mt-4 text-sm text-ember-muted">You are all caught up. Browse the problem catalog for another challenge.</p><Link to="/problems" className="se-dash-cta mt-5 inline-flex rounded-lg px-4 py-2.5 font-semibold">Browse problems</Link></>}</section>
      <p className="mt-5 text-sm text-ember-muted">{mine.total_submissions} completed {plural(mine.total_submissions,'submission')} · {mine.accepted_submissions} accepted · {formatPercentValue(mine.success_rate_percentage)} acceptance rate · {formatPercentValue(progressPercent(mine.solved_problems,stats.total_available_problems))} of problems solved</p>
    </>}
    <footer className="mt-8 border-t border-ember-border pt-4 text-xs text-ember-muted">SolveEmber · Built on the original CodeBench project. <Link to="/problems" className="hover:text-ember-coral">Explore problems</Link></footer>
  </div></div>;
};
