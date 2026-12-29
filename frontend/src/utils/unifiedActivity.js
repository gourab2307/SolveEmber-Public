const dayMs = 86400000;
const dayDate = value => new Date(`${value}T12:00:00Z`);
const iso = value => value.toISOString().slice(0, 10);
const addDays = (value, count) => iso(new Date(dayDate(value).getTime() + count * dayMs));
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && !Number.isNaN(dayDate(value).getTime());

export function dateRange(today, year = null, first = null) {
  const start = year == null ? first || addDays(today, -364) : `${year}-01-01`;
  const end = year == null ? today : `${year}-12-31` < today ? `${year}-12-31` : today;
  const result = [];
  if (!validDate(start) || !validDate(end)) return result;
  for (let date = start; date <= end; date = addDays(date, 1)) result.push(date);
  return result;
}

export function monthLabels(weeks) {
  const labels = [];
  let previousMonth = '';
  for (let index = 0; index < weeks.length; index++) {
    const day = weeks[index].find(item => item?.inRange);
    if (!day) continue;
    const month = day.date.slice(0, 7);
    if (month !== previousMonth) {
      if (labels.length && index - labels.at(-1).week < 3) labels.pop();
      labels.push({ week: index, label: new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(dayDate(day.date)) });
      previousMonth = month;
    }
  }
  return labels;
}

export function calendarWeeks(days) {
  if (!days.length) return [];
  const map = new Map(days.map(day => [day.date, day]));
  const first = dayDate(days[0].date);
  const last = dayDate(days.at(-1).date);
  const monday = (first.getUTCDay() + 6) % 7;
  const sunday = 6 - (last.getUTCDay() + 6) % 7;
  const weeks = [];
  for (let date = addDays(days[0].date, -monday); date <= addDays(days.at(-1).date, sunday); date = addDays(date, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => {
      const key = addDays(date, index);
      return map.get(key) ?? { date: key, inRange: false, intensity: 0 };
    }));
  }
  return weeks;
}

export function buildUnifiedActivity(native, leetcode, github, calendar, today, year = null) {
  const nativeDates = new Map((native?.activity?.active_dates ?? []).map(item => [item.date, Number(item.count) || 0]));
  const leetcodeDates = new Map((leetcode?.active_dates ?? []).map(item => [item.date, Number(item.count) || 0]));
  const githubDates = new Map((calendar?.days ?? []).map(item => [item.date, Number(item.count) || 0]));
  const range = dateRange(today, year, year == null ? calendar?.first_date : null);
  const days = range.map(date => {
    const solveember = nativeDates.get(date) ?? 0;
    const leethub = leetcodeDates.get(date) ?? 0;
    const githubContributions = githubDates.get(date) ?? 0;
    // GitHub may already count LeetHub commits. The max avoids adding that overlap twice.
    const intensity = Math.min(4, solveember + Math.max(leethub, githubContributions));
    return { date, solveember, leethub, github: githubContributions, intensity,
      active: solveember > 0 || leethub > 0 || githubContributions > 0, inRange: true };
  });
  let longest = 0, run = 0;
  for (const day of days) { run = day.active ? run + 1 : 0; longest = Math.max(longest, run); }
  const active = new Set(days.filter(day => day.active).map(day => day.date));
  let current = 0;
  let cursor = active.has(today) ? today : addDays(today, -1);
  while (active.has(cursor)) { current++; cursor = addDays(cursor, -1); }
  const nativeSolved = Number(native?.user_stats?.solved_problems ?? 0);
  const leetcodeSolved = Number(leetcode?.unique_problems ?? 0);
  const nativeDifficulty = native?.user_stats?.solved_by_difficulty ?? {};
  const leetcodeDifficulty = leetcode?.difficulty ?? {};
  const difficulty = Object.fromEntries(['Easy','Medium','Hard'].map(level => [level, {
    solveember: Number(nativeDifficulty[level] ?? 0), leetcode: Number(leetcodeDifficulty[level] ?? 0),
    total: Number(nativeDifficulty[level] ?? 0) + Number(leetcodeDifficulty[level] ?? 0),
  }]));
  const years = [...new Set([Number(today.slice(0,4)), ...(native?.activity?.available_years ?? []),
    ...(leetcode?.available_years ?? []), ...(calendar?.available_years ?? [])])].sort((a,b) => b-a);
  const knownLeethubShas = new Set((leetcode?.recent_solutions ?? []).map(item => item.commit_sha));
  const recent = [
    ...(native?.recent_submissions ?? []).map(item => ({ key:`solveember:${item.submission_id}`, platform:'SolveEmber',
      title:item.problem_title, detail:item.status, href:`/submissions/${item.submission_id}`,
      epoch:Date.parse(item.submitted_at) / 1000 })),
    ...(leetcode?.recent_solutions ?? []).map(item => ({ key:`leetcode:${item.commit_sha}:${item.external_problem_id}`,
      platform:'LeetCode', title:item.title, detail:item.difficulty, href:`https://github.com/${item.full_name}/commit/${item.commit_sha}`,
      epoch:Number(item.original_activity_epoch) })),
    ...(github?.recent_commits ?? []).filter(item => !item.is_leethub_solution && !knownLeethubShas.has(item.commit_sha))
      .map(item => ({ key:`github:${item.repository_id}:${item.commit_sha}`, platform:'GitHub',
        title:item.subject, detail:item.full_name, href:`https://github.com/${item.full_name}/commit/${item.commit_sha}`,
        epoch:Number(item.authored_at_epoch) })),
  ].filter(item => Number.isFinite(item.epoch)).sort((a,b) => b.epoch-a.epoch).slice(0, 10);
  return { days, weeks: calendarWeeks(days), years, activeDays: active.size, currentStreak: current, longestStreak: longest,
    problemLowerBound: Math.max(nativeSolved, leetcodeSolved), nativeSolved, leetcodeSolved,
    difficulty, recent, githubAvailable: Boolean(calendar?.available), githubContributions: calendar?.total_contributions ?? null };
}
