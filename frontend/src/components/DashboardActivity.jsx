import React, { useEffect, useMemo, useState } from 'react';
import { activityCalendar, dayInKolkata } from '../utils/dashboardData';
import { api } from '../services/api';
import { LeetCodeActivity } from './LeetCodeActivity';
import { GitHubActivity } from './GitHubActivity';
import { UnifiedOverview } from './UnifiedOverview';
import { DifficultyChart, WeeklyActivity } from './DashboardCharts';

const tabs = [
  { name: 'Overview', color: '#FF8A32' },
  { name: 'LeetCode', color: '#FACC15' },
  { name: 'GFG', color: '#22C55E' },
  { name: 'GitHub', color: '#A78BFA' },
  { name: 'SolveEmber', color: '#FF7043' },
];
const shades = ['#292A30', '#663a29', '#aa542f', '#ed7037', '#ffb454'];
const intensity = count => count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count === 3 ? 3 : 4;

export function DashboardActivity({ activity, native, leetcode, github: githubSource, calendar: officialCalendar, sourceErrors, leethubRevision, onSourceUpdate }) {
  const today = dayInKolkata();
  const [tab, setTab] = useState('Overview');
  const [year, setYear] = useState(activity.available_years?.[0] ?? Number(today.slice(0, 4)));
  const [selected, setSelected] = useState(null);
  const [leethub, setLeethub] = useState(undefined);
  const [github, setGithub] = useState(undefined);
  const [githubError, setGithubError] = useState('');
  const [leethubError, setLeethubError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => { if (leetcode) setLeethub(leetcode); }, [leetcode]);
  useEffect(() => { if (githubSource) setGithub(githubSource); }, [githubSource]);
  useEffect(() => { if (leethubRevision) setLeethub(undefined); }, [leethubRevision]);
  const [refreshing, setRefreshing] = useState(false);
  const refreshLeethub = async () => {
    if (refreshing) return;
    setRefreshing(true); setLeethubError('');
    try {
      const status = (await api.connections.syncStatus()).data;
      for (const repo of status.repositories ?? []) {
        if (repo.sync_status !== 'running') await api.connections.syncNow(repo.id);
      }
      for (let attempt = 0; attempt < 90 && status.repositories?.length; attempt++) {
        const current = (await api.connections.syncStatus()).data.repositories ?? [];
        if (!current.some(repo => repo.sync_status === 'running')) {
          const failed = current.find(repo => repo.sync_status === 'error');
          if (failed) throw new Error(failed.sync_error || 'LeetHub synchronization failed.');
          break;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
      const updated = (await api.dashboard.leetcode()).data;
      setLeethub(updated); onSourceUpdate?.('leetcode', updated);
    } catch (error) { setLeethubError(error.message); }
    finally { setRefreshing(false); }
  };
  useEffect(() => {
    if (tab !== 'LeetCode' || leethub !== undefined) return;
    let active = true;
    setLeethubError('');
    api.dashboard.leetcode().then(result => { if (active) setLeethub(result.data); })
      .catch(error => { if (active) setLeethubError(error.message); });
    return () => { active = false; };
  }, [tab, leethub, retry]);
  useEffect(() => {
    if (tab !== 'GitHub' || github !== undefined) return;
    let active = true;
    api.dashboard.github().then(result => { if (active) setGithub(result.data); })
      .catch(error => { if (active) setGithubError(error.message); });
    return () => { active = false; };
  }, [tab, github, retry]);
  const years = tab === 'LeetCode' ? leethub?.available_years : activity.available_years;
  const available = years?.length ? years : [Number(today.slice(0, 4))];
  const calendar = useMemo(() => activityCalendar(year, activity.active_dates ?? [], today), [year, activity.active_dates, today]);
  const selectedDay = selected ?? (year === Number(today.slice(0, 4)) ? today : `${year}-12-31`);
  const count = activity.active_dates?.find(item => item.date === selectedDay)?.count ?? 0;
  return <section className="se-dash-card p-5 sm:p-6" aria-labelledby="activity-heading">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="activity-heading" className="text-xl font-bold tracking-tight sm:text-2xl">Coding activity</h2>{tab !== 'GitHub' && tab !== 'Overview' && <label className="text-xs text-ember-muted">Year <select value={available.includes(year) ? year : available[0]} onChange={event => { setYear(Number(event.target.value)); setSelected(null); }} className="ml-2 rounded-lg border border-ember-border bg-ember-elevated px-3 py-1.5 text-ember-text">{available.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}</div>
    <div role="tablist" aria-label="Activity platform" className="mt-3 flex gap-1 overflow-x-auto border-b border-ember-border">{tabs.map(item => <button type="button" key={item.name} role="tab" aria-selected={tab === item.name} onClick={() => setTab(item.name)} className={`se-activity-tab inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3 py-2 text-sm ${tab === item.name ? 'is-active' : ''}`}><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }}/>{item.name}</button>)}</div>
    {tab === 'Overview' ? <UnifiedOverview native={native} leetcode={leetcode} github={githubSource} calendar={officialCalendar} sourceErrors={sourceErrors} onSelectTab={setTab}/> : tab === 'LeetCode' ? leethubError ? <div role="alert" className="py-10 text-center text-sm">{leethubError}<button type="button" className="ml-2 text-ember-amber underline" onClick={() => { setLeethub(undefined); setRetry(value => value + 1); }}>Retry</button></div> : leethub === undefined ? <p role="status" className="py-10 text-center text-sm text-ember-muted">Loading imported activity…</p> : <LeetCodeActivity data={leethub} year={available.includes(year) ? year : available[0]} onRefresh={refreshLeethub} refreshing={refreshing}/> : tab === 'GitHub' ? githubError ? <div role="alert" className="py-10 text-sm">{githubError}<button type="button" className="ml-2 underline" onClick={() => { setGithub(undefined); setGithubError(''); setRetry(value => value + 1); }}>Retry</button></div> : github === undefined ? <p role="status" className="py-10 text-sm text-ember-muted">Loading tracked GitHub activity…</p> : <GitHubActivity data={github} onReload={async () => { const updated=(await api.dashboard.github()).data;setGithub(updated);onSourceUpdate?.('github',updated); }} onCalendarRefresh={updated => onSourceUpdate?.('calendar',updated)}/> : tab !== 'SolveEmber' ? <div className="flex min-h-56 flex-col items-center justify-center text-center"><p className="font-semibold">{tab} integration coming soon</p><p className="mt-2 max-w-sm text-ember-muted">No {tab} activity has been imported. Connectable platform data will appear here when that integration is available.</p></div> : <>
      <div className="mt-5 max-w-full overflow-x-auto pb-2" aria-label={`${year} ${tab} contribution calendar`}><div className="w-full min-w-[890px]"><div className="relative ml-10 h-5" style={{ width: 'calc(100% - 40px)' }}>{calendar.months.map(month => <span key={`${month.label}-${month.week}`} className="absolute top-0 text-[11px] text-ember-muted" style={{ left: `${month.week / calendar.weeks.length * 100}%` }}>{month.label}</span>)}</div><div className="flex gap-2"><div className="flex w-8 shrink-0 flex-col gap-1 text-[10px] text-ember-muted">{['Mon','','Wed','','Fri','',''].map((label,index) => <span key={index} className="h-3 leading-3">{label}</span>)}</div><div className="grid min-w-0 flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${calendar.weeks.length}, minmax(12px, 1fr))` }}>{calendar.weeks.map((week,index) => <div key={index} className="flex flex-col gap-1">{week.map(day => day.inYear && !day.future ? <button key={day.date} type="button" aria-label={`${day.date}: ${day.count} completed SolveEmber ${day.count === 1 ? 'submission' : 'submissions'}`} title={`${day.date}: ${day.count} completed submissions`} onClick={() => setSelected(day.date)} className={`se-heat-cell h-3 w-full rounded-[3px] ${selectedDay === day.date ? 'ring-1 ring-white ring-offset-1 ring-offset-ember-card' : ''}`} style={{ backgroundColor: shades[intensity(day.count)] }}/> : <span key={day.date} className="h-3 w-full" aria-hidden="true"/>)}</div>)}</div></div></div></div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-ember-border pb-3 text-xs text-ember-muted"><span>{activity.timezone || 'Asia/Kolkata'} · Completed submissions</span><span className="flex items-center gap-1">Less {shades.map((color,index) => <span key={index} className="h-3 w-3 rounded-[3px]" style={{ backgroundColor: color }} aria-hidden="true"/>)} More</span></div>
      <p className="mt-3 text-sm text-ember-text"><strong>{selectedDay}</strong><span className="mx-2 text-ember-muted">·</span>{count} completed {count === 1 ? 'submission' : 'submissions'} on SolveEmber</p>
      {!activity.active_dates?.length && <p className="mt-2 text-xs text-ember-muted">Your activity will appear after your first completed submission.</p>}
      <div className="mt-5 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]"><DifficultyChart solved={native.user_stats.solved_by_difficulty} totals={native.difficulty_totals}/><WeeklyActivity activeDates={activity.active_dates ?? []}/></div>
    </>}
  </section>;
}
