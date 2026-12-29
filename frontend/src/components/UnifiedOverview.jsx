import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { currentWeek, dayInKolkata, formatDashboardTimestamp } from '../utils/dashboardData';
import { buildUnifiedActivity, monthLabels } from '../utils/unifiedActivity';

const heatColors = ['#292A30','#663a29','#aa542f','#ed7037','#ffb454'];
const difficultyColors = { Easy:'#42D99A', Medium:'#F8C939', Hard:'#ef6860' };
const platformColors = { SolveEmber:'#ff7043', LeetCode:'#facc15', GitHub:'#a78bfa' };

export function UnifiedOverview({ native, leetcode, github, calendar, sourceErrors, onSelectTab }) {
  const today = dayInKolkata();
  const [year, setYear] = useState(null);
  const [yearCalendar, setYearCalendar] = useState(null);
  const [calendarError, setCalendarError] = useState('');
  useEffect(() => {
    if (year == null) { setYearCalendar(null); setCalendarError(''); return; }
    let active = true;
    setYearCalendar(null); setCalendarError('');
    if (!calendar?.available) return;
    api.development.calendar(year).then(result => { if (active) setYearCalendar(result.data); })
      .catch(error => { if (active) setCalendarError(error.message); });
    return () => { active = false; };
  }, [year, calendar?.available]);
  const selectedCalendar = year == null ? calendar : yearCalendar;
  const combined = useMemo(() => buildUnifiedActivity(native, leetcode, github, selectedCalendar, today, year),
    [native, leetcode, github, selectedCalendar, today, year]);
  const rolling = useMemo(() => buildUnifiedActivity(native, leetcode, github, calendar, today),
    [native, leetcode, github, calendar, today]);
  const labels = monthLabels(combined.weeks);
  const week = currentWeek(rolling.days.map(day => ({ date:day.date, count:day.intensity })), today).map(day => {
    const source = rolling.days.find(item => item.date === day.date);
    return { ...day, solveember:source?.solveember ?? 0, leethub:source?.leethub ?? 0, github:source?.github ?? 0 };
  });
  const maxWeek = Math.max(1,...week.flatMap(day => [day.solveember,day.leethub,day.github]));
  const difficultyTotal = Object.values(combined.difficulty).reduce((sum,item)=>sum+item.total,0);
  let angle = 0;
  const stops = ['Easy','Medium','Hard'].map(level => {
    const start = angle; angle += difficultyTotal ? combined.difficulty[level].total / difficultyTotal * 360 : 0;
    return `${difficultyColors[level]} ${start}deg ${angle}deg`;
  });
  const gradient = `conic-gradient(${stops.join(',')}${difficultyTotal ? '' : ',#34363b 0deg 360deg'})`;
  return <div className="space-y-4 py-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Combined activity</h3><p className="mt-1 text-xs text-ember-muted">Dates are joined by calendar day. SolveEmber and LeetHub use Asia/Kolkata; GitHub uses its supplied calendar date.</p></div><label className="text-xs text-ember-muted">Period <select value={year ?? 'rolling'} onChange={event => setYear(event.target.value === 'rolling' ? null : Number(event.target.value))} className="ml-2 rounded-lg border border-ember-border bg-ember-elevated px-2 py-1 text-ember-text"><option value="rolling">Last 12 months</option>{combined.years.map(value => <option key={value} value={value}>{value}</option>)}</select></label></div>
    {(calendarError || sourceErrors?.length > 0) && <p className="text-xs text-ember-muted">{calendarError ? `GitHub calendar unavailable: ${calendarError}. ` : ''}{sourceErrors?.length ? `${sourceErrors.join(', ')} data is temporarily unavailable.` : ''} Showing available sources only.</p>}
    <div className="max-w-full overflow-x-auto pb-2" aria-label="Combined coding activity calendar"><div className="min-w-[890px]"><div className="relative ml-9 h-5">{labels.map(label=><span key={`${label.week}-${label.label}`} className="absolute text-[11px] text-ember-muted" style={{left:`${label.week / Math.max(1,combined.weeks.length) * 100}%`}}>{label.label}</span>)}</div><div className="flex gap-2"><div className="flex w-7 shrink-0 flex-col gap-1 text-[10px] text-ember-muted">{['Mon','','Wed','','Fri','','Sun'].map((label,index)=><span key={index} className="h-3">{label}</span>)}</div><div className="grid flex-1 gap-1" style={{gridTemplateColumns:`repeat(${Math.max(1,combined.weeks.length)}, minmax(12px, 1fr))`}}>{combined.weeks.map((days,index)=><div key={index} className="flex flex-col gap-1">{days.map(day => day.inRange ? <span key={day.date} title={`${day.date} · SolveEmber ${day.solveember} completed submissions · LeetCode ${day.leethub} solution commits · GitHub ${day.github} contributions`} aria-label={`${day.date}: ${day.solveember} SolveEmber submissions, ${day.leethub} LeetCode solution commits, ${day.github} GitHub contributions`} className="h-3 rounded-[3px]" style={{backgroundColor:heatColors[day.intensity]}}/> : <span key={day.date} className="h-3"/>)}</div>)}</div></div></div></div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ember-border pb-3 text-xs text-ember-muted"><span>Intensity: SolveEmber submissions + max(LeetHub commits, GitHub contributions), capped at 4. This is a visual scale, not a unique-event count.</span><span className="flex items-center gap-1">Less {heatColors.map((color,index)=><span key={index} className="h-3 w-3 rounded-[3px]" style={{backgroundColor:color}}/>)} More</span></div>
    <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]"><section className="rounded-xl border border-ember-border p-4"><h3 className="font-semibold">Difficulty across problem platforms</h3><p className="mt-1 text-xs text-ember-muted">Platform problem records; a problem solved on both platforms appears in each platform’s count.</p><div className="mt-4 flex flex-col items-center gap-5 sm:flex-row"><div className="relative h-40 w-40 shrink-0 rounded-full" style={{background:gradient}} role="img" aria-label={`${difficultyTotal} platform problem records by difficulty`}><div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-ember-card"><strong className="text-xl">{difficultyTotal}</strong><span className="text-xs text-ember-muted">platform solves</span></div></div><div className="w-full space-y-3">{['Easy','Medium','Hard'].map(level => {const item=combined.difficulty[level];const percent=difficultyTotal?item.total/difficultyTotal*100:0;return <div key={level}><div className="flex justify-between gap-2 text-sm"><span style={{color:difficultyColors[level]}}>{level}</span><span>{item.total} · {percent.toFixed(1)}%</span></div><div className="mt-1 h-2 rounded-full bg-ember-elevated"><div className="h-full rounded-full" style={{width:`${percent}%`,backgroundColor:difficultyColors[level]}}/></div><p className="mt-1 text-[11px] text-ember-muted">SolveEmber {item.solveember} · LeetCode {item.leetcode}</p></div>})}</div></div></section>
    <section className="rounded-xl border border-ember-border p-4"><h3 className="font-semibold">Weekly activity</h3><p className="mt-1 text-xs text-ember-muted">Current week · completed submissions, solution commits, and official contributions</p><div className="mt-5 flex h-40 items-end gap-2 border-b border-ember-border">{week.map(day=><div key={day.date} className="flex h-full flex-1 items-end justify-center gap-0.5" role="group" aria-label={`${day.date}: ${day.solveember} SolveEmber submissions, ${day.leethub} LeetCode solution commits, ${day.github} GitHub contributions`}>{[['solveember','#ff7043'],['leethub','#facc15'],['github','#a78bfa']].map(([key,color])=><span key={key} className="w-1/3 rounded-t" style={{height:`${day[key]?Math.max(5,day[key]/maxWeek*100):0}%`,backgroundColor:color}} title={`${day.date}: ${day[key]} ${key}`}/>)}</div>)}</div><div className="mt-2 grid grid-cols-7 text-center text-[11px] text-ember-muted">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(label=><span key={label}>{label}</span>)}</div><div className="mt-3 flex flex-wrap gap-3 text-xs text-ember-muted">{Object.entries(platformColors).map(([name,color])=><span key={name} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{backgroundColor:color}}/>{name}</span>)}</div></section></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
      {name:'LeetCode',tab:'LeetCode',value:leetcode?.available ? `${leetcode.unique_problems} unique problems` : 'Not connected',detail:leetcode?.last_synced_at ? `Last synced ${formatDashboardTimestamp(leetcode.last_synced_at)}` : 'LeetHub import'},
      {name:'GitHub',tab:'GitHub',value:calendar?.available ? `${calendar.total_contributions} official contributions` : 'Not connected',detail:github?.available ? `${github.tracked_commits} tracked commits` : 'No tracked repositories'},
      {name:'SolveEmber',tab:'SolveEmber',value:`${native?.user_stats?.solved_problems ?? 0} solved problems`,detail:`${native?.user_stats?.total_submissions ?? 0} completed submissions`},
      {name:'GFG',tab:'GFG',value:'Coming soon',detail:'No activity imported'},
    ].map(item=><button type="button" key={item.name} onClick={()=>onSelectTab(item.tab)} className="rounded-xl border border-ember-border bg-ember-elevated p-4 text-left transition-colors hover:border-ember-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-ember-coral"><strong className="block">{item.name}</strong><span className="mt-2 block text-sm">{item.value}</span><span className="mt-1 block text-xs text-ember-muted">{item.detail}</span></button>)}</div>
    <section className="rounded-xl border border-ember-border p-4"><h3 className="font-semibold">Recent activity</h3>{combined.recent.length ? <ul className="mt-2 divide-y divide-ember-border">{combined.recent.map(item=><li key={item.key} className="flex flex-wrap items-center gap-3 py-2 text-sm"><span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor:platformColors[item.platform]}} aria-hidden="true"/><span className="min-w-0 flex-1">{item.href.startsWith('/') ? <Link to={item.href} className="font-medium hover:text-ember-coral">{item.title}</Link> : <a href={item.href} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-ember-coral">{item.title}</a>}<span className="ml-2 text-xs text-ember-muted">{item.platform} · {item.detail}</span></span><time className="text-xs text-ember-muted">{formatDashboardTimestamp(new Date(item.epoch*1000))}</time></li>)}</ul> : <p className="mt-2 text-sm text-ember-muted">No recorded activity yet.</p>}</section>
  </div>;
}
