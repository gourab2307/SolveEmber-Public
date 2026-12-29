import React from 'react';
import { currentWeek, dayInKolkata, difficultySegments } from '../utils/dashboardData';
import { formatPercentValue } from '../utils/resultPresentation';

const colors = { Easy: '#42D99A', Medium: '#F8C939', Hard: '#FF7043' };

export function DifficultyChart({ solved, totals }) {
  const result = difficultySegments(solved, totals);
  const [easy, medium, hard] = result.segments;
  const gradient = `conic-gradient(${colors.Easy} 0deg ${easy.end}deg, ${colors.Medium} ${easy.end}deg ${medium.end}deg, ${colors.Hard} ${medium.end}deg ${hard.end}deg, #34363b ${hard.end}deg 360deg)`;
  return <section className="se-dash-card p-5 sm:p-6" aria-labelledby="difficulty-heading"><h2 id="difficulty-heading" className="text-xl font-bold tracking-tight sm:text-2xl">Difficulty breakdown</h2><div className="mt-5 flex flex-col items-center gap-6 sm:flex-row"><div className="se-donut relative h-44 w-44 shrink-0 rounded-full" style={{ background: gradient }} role="img" aria-label={`${result.solved} of ${result.total} problems solved: ${easy.value} Easy, ${medium.value} Medium, ${hard.value} Hard`}><div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full bg-ember-card"><strong className="text-xl font-bold">{result.solved} / {result.total}</strong><span className="text-sm text-ember-muted">Solved</span></div></div><div className="w-full min-w-0 space-y-4">{result.segments.map(item => <div key={item.level}><div className="flex items-center justify-between gap-3 text-sm"><span className="inline-flex items-center gap-2 font-semibold"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: colors[item.level] }}/>{item.level}</span><span>{item.value} / {item.available} <span className="text-ember-muted">· {formatPercentValue(item.percent)}</span></span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-[#34363b]"><div className="h-full rounded-full" style={{ width: `${item.percent}%`, backgroundColor: colors[item.level] }}/></div></div>)}</div></div></section>;
}

export function WeeklyActivity({ activeDates }) {
  const week = currentWeek(activeDates, dayInKolkata());
  const max = Math.max(1, ...week.map(day => day.count));
  const total = week.reduce((sum, day) => sum + day.count, 0);
  return <section className="se-dash-card p-5 sm:p-6" aria-labelledby="weekly-heading"><h2 id="weekly-heading" className="text-xl font-bold tracking-tight sm:text-2xl">Weekly activity</h2><p className="mt-1 text-xs text-ember-muted">Current week · Asia/Kolkata · {total} completed {total === 1 ? 'submission' : 'submissions'}</p><div className="mt-6 grid h-48 grid-cols-7 items-end gap-2 border-b border-ember-border bg-[repeating-linear-gradient(to_top,transparent_0px,transparent_37px,#292A30_38px)] sm:gap-3" role="group" aria-label="Completed submissions by weekday">{week.map((day,index) => <div key={day.date} className="flex h-full flex-col justify-end"><div className="w-full rounded-t-md bg-ember-coral transition-colors hover:bg-ember-amber" style={{ height: day.count ? `${Math.max(8, day.count / max * 100)}%` : '0%' }} title={`${day.date}: ${day.count} completed submissions`} role="img" aria-label={`${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][index]} ${day.date}: ${day.count} completed submissions`}/></div>)}</div><div className="mt-2 grid grid-cols-7 gap-2 text-center text-xs text-ember-muted sm:gap-3">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(label => <span key={label}>{label}</span>)}</div>{!total && <p className="mt-3 text-xs text-ember-muted">No completed submissions this week yet.</p>}</section>;
}
