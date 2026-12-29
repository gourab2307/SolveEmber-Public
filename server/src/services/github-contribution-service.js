import { githubConnectionService, ConnectionError } from './github-connection-service.js';
import { githubClient } from './github-client.js';

const cacheAgeMs = 15 * 60 * 1000;
const isoDay = date => date.toISOString().slice(0, 10);
const yesterday = date => { const copy = new Date(`${date}T12:00:00Z`); copy.setUTCDate(copy.getUTCDate() - 1); return isoDay(copy); };

export function calendarStats(viewer, now = new Date()) {
  const collection = viewer.contributionsCollection;
  const calendar = collection.contributionCalendar;
  const days = calendar.weeks.flatMap(week => week.contributionDays)
    .filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isSafeInteger(day.contributionCount) && day.contributionCount >= 0)
    .map(day => ({ date: day.date, count: day.contributionCount, level: day.contributionLevel }));
  const counts = new Map(days.map(day => [day.date, day.count]));
  let longest = 0, run = 0;
  for (const day of days) { run = day.count ? run + 1 : 0; longest = Math.max(longest, run); }
  const today = days.at(-1)?.date ?? isoDay(now);
  let cursor = counts.has(today) && counts.get(today) > 0 ? today : yesterday(today);
  let current = 0;
  if (Math.abs(Date.parse(`${today}T00:00:00Z`) - Date.parse(`${isoDay(now)}T00:00:00Z`)) <= 86400000)
    while (counts.get(cursor) > 0) { current++; cursor = yesterday(cursor); }
  return { total_contributions: calendar.totalContributions, active_days: days.filter(day => day.count > 0).length,
    current_streak: current, longest_streak: longest, days,
    first_date: days[0]?.date ?? null, last_date: days.at(-1)?.date ?? null,
    available_years: collection.contributionYears ?? [] };
}

export function createGithubContributionService({ connections = githubConnectionService, github = githubClient,
  now = () => new Date() } = {}) {
  const cache = new Map();
  const pending = new Map();
  return {
    async calendar(userId, year = null, refresh = false) {
      const currentYear = now().getUTCFullYear();
      if (year !== null && (!Number.isInteger(year) || year < 2008 || year > currentYear))
        throw new ConnectionError('Invalid contribution year.');
      const { token, githubUserId } = await connections.calendarAccess(userId);
      const key = `${userId}:${githubUserId}:${year ?? 'rolling'}`;
      const cached = cache.get(key);
      if (!refresh && cached && now().getTime() - cached.at < cacheAgeMs) return cached.value;
      if (pending.has(key)) return pending.get(key);
      const work = (async () => {
        const viewer = await github.contributionCalendar(token, year);
        const value = { available: true, source: 'Official GitHub contribution calendar',
          scope: year == null ? 'rolling' : 'year', year,
          ...calendarStats(viewer, now()), fetched_at: now().toISOString() };
        cache.set(key, { at: now().getTime(), value });
        return value;
      })().finally(() => pending.delete(key));
      pending.set(key, work);
      return work;
    },
  };
}

export const githubContributionService = createGithubContributionService();
