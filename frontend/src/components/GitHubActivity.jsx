import React, { useEffect, useMemo, useState } from 'react';
import { currentWeek, dayInKolkata, formatDashboardTimestamp } from '../utils/dashboardData';
import { api } from '../services/api';
import { monthLabels } from '../utils/unifiedActivity';

const colors = ['#292A30', '#493269', '#7041a1', '#9b5de5', '#c084fc'];
const levelIndex = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

function contributionWeeks(days = []) {
  const weeks = [];
  let current = [];
  for (const day of days) {
    const weekday = new Date(`${day.date}T12:00:00Z`).getUTCDay();
    if (weekday === 0 && current.length) { weeks.push(current); current = []; }
    current[weekday] = day;
  }
  if (current.length) weeks.push(current);
  return weeks;
}

export function GitHubActivity({ data, onReload, onCalendarRefresh }) {
  const [period, setPeriod] = useState(null);
  const [official, setOfficial] = useState(null);
  const [calendarError, setCalendarError] = useState('');
  const [loadingCalendar, setLoadingCalendar] = useState(true);
  const [refreshingCalendar, setRefreshingCalendar] = useState(false);
  const [syncingCommits, setSyncingCommits] = useState(false);
  const [syncError, setSyncError] = useState('');
  useEffect(() => {
    let active = true;
    setLoadingCalendar(true); setCalendarError('');
    api.development.calendar(period).then(result => { if (active) setOfficial(result.data); })
      .catch(error => { if (active) { setOfficial(null); setCalendarError(error.message); } })
      .finally(() => { if (active) setLoadingCalendar(false); });
    return () => { active = false; };
  }, [period]);
  const weeks = useMemo(() => contributionWeeks(official?.days), [official?.days]);
  const months = useMemo(() => monthLabels(weeks.map(week => week.map(day => day && { ...day, inRange: true }))), [weeks]);
  const week = currentWeek(data.active_dates ?? [], dayInKolkata());
  const refreshCalendar = async () => {
    if (refreshingCalendar) return;
    setRefreshingCalendar(true); setCalendarError('');
    try { const updated = (await api.development.refreshCalendar(period)).data;setOfficial(updated);if (period == null) onCalendarRefresh?.(updated); }
    catch (error) { setCalendarError(error.message); }
    finally { setRefreshingCalendar(false); }
  };
  const syncTracked = async () => {
    if (syncingCommits) return;
    setSyncingCommits(true); setSyncError('');
    try {
      const status = (await api.development.status()).data;
      for (const repo of status.repositories ?? []) if (repo.sync_status !== 'running') await api.development.sync(repo.id);
      for (let attempt = 0; attempt < 90 && status.repositories?.length; attempt++) {
        const current = (await api.development.status()).data.repositories ?? [];
        if (!current.some(repo => repo.sync_status === 'running')) {
          const failed = current.find(repo => repo.sync_status === 'error');
          if (failed) throw new Error(failed.sync_error || 'GitHub activity sync failed.');
          break;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
      await onReload();
    } catch (error) { setSyncError(error.message); }
    finally { setSyncingCommits(false); }
  };
  if (!data.available) return <p className="py-10 text-sm text-ember-muted">GitHub development tracking will be available after migration 13 is applied.</p>;
  return <div className="space-y-6 py-5">
    <section className="space-y-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">Official GitHub contributions</h3><p className="mt-1 text-xs text-ember-muted">GitHub contribution calendar for your connected account. Includes contribution types counted by GitHub, subject to account visibility.</p></div><button type="button" onClick={refreshCalendar} disabled={refreshingCalendar || loadingCalendar} className="rounded-lg border border-purple-400 px-3 py-1.5 text-xs text-purple-300 disabled:opacity-50">{refreshingCalendar ? 'Refreshing…' : 'Refresh calendar'}</button></div>
      {calendarError && <p role="alert" className="text-sm text-rose-300">{calendarError}</p>}
      {loadingCalendar ? <p role="status" className="text-sm text-ember-muted">Loading official calendar…</p> : official && <>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{[['Total contributions',official.total_contributions],['Active days',official.active_days],['Current streak',`${official.current_streak} days`],['Longest streak',`${official.longest_streak} days`]].map(([label,value]) => <div key={label} className="rounded-lg border border-ember-border bg-ember-elevated p-3"><p className="text-xs text-ember-muted">{label}</p><strong className="mt-1 block text-lg">{value}</strong></div>)}</div>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ember-muted">{official.first_date} to {official.last_date} · Updated {formatDashboardTimestamp(official.fetched_at)}</p><label className="text-xs text-ember-muted">Period <select value={period ?? 'rolling'} onChange={event => setPeriod(event.target.value === 'rolling' ? null : Number(event.target.value))} className="ml-2 rounded-lg border border-ember-border bg-ember-elevated px-2 py-1 text-ember-text"><option value="rolling">Last 12 months</option>{official.available_years?.map(year => <option key={year} value={year}>{year}</option>)}</select></label></div>
        <div className="max-w-full overflow-x-auto pb-2" aria-label="Official GitHub contribution calendar"><div className="min-w-[890px]"><div className="relative ml-9 h-5">{months.map(month => <span key={`${month.week}-${month.label}`} className="absolute text-[11px] text-ember-muted" style={{left:`${month.week / Math.max(1,weeks.length) * 100}%`}}>{month.label}</span>)}</div><div className="flex gap-2"><div className="flex w-7 shrink-0 flex-col gap-1 text-[10px] text-ember-muted">{['Sun','','Tue','','Thu','','Sat'].map((label,index)=><span key={index} className="h-3">{label}</span>)}</div><div className="grid flex-1 gap-1" style={{gridTemplateColumns:`repeat(${weeks.length}, minmax(12px, 1fr))`}}>{weeks.map((days,index)=><div key={index} className="flex flex-col gap-1">{Array.from({length:7},(_,weekday)=>{const day=days[weekday];return day ? <span key={day.date} title={`${day.date}: ${day.count} GitHub contributions`} aria-label={`${day.date}: ${day.count} GitHub contributions`} className="h-3 rounded-[3px]" style={{backgroundColor:colors[levelIndex[day.level] ?? 0]}}/> : <span key={weekday} className="h-3"/>})}</div>)}</div></div></div></div>
        <div className="flex items-center justify-end gap-1 text-xs text-ember-muted">Less {colors.map((color,index)=><span key={index} className="h-3 w-3 rounded-[3px]" style={{backgroundColor:color}}/>)} More</div>
      </>}
    </section>
    <section className="space-y-4 border-t border-ember-border pt-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">Tracked repository commits</h3><p className="mt-1 text-xs text-ember-muted">Commits attributed to you in repositories selected for development tracking. These counts differ from official GitHub contributions.</p><p className="mt-1 text-xs text-ember-muted">Last synced: {data.last_synced_at ? formatDashboardTimestamp(data.last_synced_at) : 'Never'}</p></div><button type="button" disabled={syncingCommits} onClick={syncTracked} className="rounded-lg border border-purple-400 px-3 py-1.5 text-xs text-purple-300 disabled:opacity-50">{syncingCommits ? 'Syncing…' : 'Sync tracked commits'}</button></div>
      {syncError && <p role="alert" className="text-sm text-rose-300">{syncError}</p>}
      <div className="grid gap-2 sm:grid-cols-3">{[['Tracked commits',data.tracked_commits],['Tracked repositories',data.tracked_repositories],['LeetHub commits flagged',data.leethub_solution_commits]].map(([label,value]) => <div key={label} className="rounded-lg border border-ember-border bg-ember-elevated p-3"><p className="text-xs text-ember-muted">{label}</p><strong className="mt-1 block text-lg">{value}</strong></div>)}</div>
      <div className="grid gap-5 lg:grid-cols-2"><div><h4 className="font-semibold">Repository distribution</h4>{data.repository_counts?.length ? <ul className="mt-2 space-y-2 text-sm">{data.repository_counts.map(repo => <li key={repo.id} className="flex justify-between gap-3"><span className="min-w-0 break-all">{repo.full_name}</span><strong>{repo.count}</strong></li>)}</ul> : <p className="mt-2 text-sm text-ember-muted">Select repositories in Connected accounts to track commits.</p>}<h4 className="mt-5 font-semibold">Weekly tracked commits</h4><div className="mt-2 flex h-24 items-end gap-2">{week.map(day => <div key={day.date} className="flex flex-1 flex-col items-center gap-1 text-[10px] text-ember-muted"><div className="w-full rounded-t bg-purple-500" style={{height:`${Math.max(2,day.count / Math.max(1,...week.map(item=>item.count)) * 68)}px`}}/><span>{day.date.slice(5)}</span></div>)}</div></div><div><h4 className="font-semibold">Recent tracked commits</h4>{data.recent_commits?.length ? <ul className="mt-2 divide-y divide-ember-border">{data.recent_commits.map(item => <li key={`${item.repository_id}:${item.commit_sha}`} className="py-2 text-sm"><a href={`https://github.com/${item.full_name}/commit/${item.commit_sha}`} target="_blank" rel="noopener noreferrer" className="font-medium text-purple-300 hover:underline">{item.subject || item.commit_sha.slice(0,7)}</a><p className="text-xs text-ember-muted">{item.full_name} · {formatDashboardTimestamp(new Date(item.authored_at_epoch * 1000))}{item.is_leethub_solution ? ' · LeetHub solution' : ''}</p></li>)}</ul> : <p className="mt-2 text-sm text-ember-muted">No tracked repository commits imported yet.</p>}</div></div>
    </section>
  </div>;
}
