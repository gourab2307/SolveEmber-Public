import { execute } from '../config/database.js';
import { config } from '../config/env.js';

const completed = "'Accepted','Wrong Answer','Compilation Error','Runtime Error','Time Limit Exceeded','Memory Limit Exceeded'";
const number = value => Number(value ?? 0);
const percent = (part, whole) => whole ? Math.round(part / whole * 1000) / 10 : 0;

export function dayInZone(epoch, timezone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(number(epoch) * 1000));
}

export function activitySummary(epochs, now = new Date(), timezone = config.activityTimezone) {
  const days = new Map();
  for (const epoch of epochs) {
    const day = dayInZone(epoch, timezone);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  const today = dayInZone(now.getTime() / 1000, timezone);
  const active_dates = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));
  const available_years = [...new Set([Number(today.slice(0, 4)), ...active_dates.map(item => Number(item.date.slice(0, 4)))])].sort((a, b) => b - a);
  const dates = Array.from({ length: 365 }, (_, index) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (364 - index));
    return date.toISOString().slice(0, 10);
  });
  const active = [...days.keys()].sort();
  let longest = 0;
  let run = 0;
  let previous;
  for (const day of active) {
    const value = Date.parse(`${day}T00:00:00Z`);
    run = previous !== undefined && value - previous === 86400000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = value;
  }
  let current = 0;
  const cursor = new Date(`${today}T00:00:00Z`);
  if (!days.has(today)) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (days.has(cursor.toISOString().slice(0, 10))) {
    current++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { timezone, current_streak: current, longest_streak: longest,
    active_days: dates.filter(date => days.has(date)).length, active_dates, available_years,
    daily_activity: dates.map(date => ({ date, count: days.get(date) ?? 0 })) };
}

export function createDashboardService(query = execute, now = () => new Date()) {
  const rows = async (sql, params = []) => (await query(sql, params))[0];
  return {
    async stats(userId = null) {
      const totals = await rows('SELECT difficulty, COUNT(*) AS total FROM problems GROUP BY difficulty');
      const difficulty_totals = { Easy: 0, Medium: 0, Hard: 0 };
      for (const row of totals) difficulty_totals[row.difficulty] = number(row.total);
      const total_available_problems = Object.values(difficulty_totals).reduce((a, b) => a + b, 0);
      const platform = (await rows(`SELECT COUNT(*) AS total, COALESCE(SUM(status = 'Accepted'), 0) AS accepted FROM submissions WHERE status IN (${completed})`))[0];
      const platform_stats = { total_submissions: number(platform.total), accepted_submissions: number(platform.accepted),
        acceptance_rate_percentage: percent(number(platform.accepted), number(platform.total)) };
      const emptyUser = { solved_problems: 0, total_submissions: 0, accepted_submissions: 0, success_rate_percentage: 0,
        solved_by_difficulty: { Easy: 0, Medium: 0, Hard: 0 }, attempted_unsolved: 0 };
      if (!userId) return { total_available_problems, difficulty_totals, platform_stats, user_stats: emptyUser,
        recent_submissions: [], topic_progress: [], solved_problems: [], attempted_problems: [], suggested_problems: [],
        activity: activitySummary([], now()) };

      const [summary] = await rows(`SELECT COUNT(*) AS total, COALESCE(SUM(status = 'Accepted'), 0) AS accepted FROM submissions WHERE user_id = ? AND status IN (${completed})`, [userId]);
      const solved = await rows("SELECT p.problem_id, p.slug, p.title, p.difficulty, p.topic FROM problems p WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.user_id = ? AND s.problem_id = p.problem_id AND s.status = 'Accepted') ORDER BY p.problem_id", [userId]);
      const attempts = await rows(`SELECT p.problem_id, p.slug, p.title, p.difficulty, p.topic FROM problems p WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.user_id = ? AND s.problem_id = p.problem_id AND s.status IN (${completed})) AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.user_id = ? AND s.problem_id = p.problem_id AND s.status = 'Accepted') ORDER BY p.problem_id`, [userId, userId]);
      const recent = await rows(`SELECT s.submission_id, s.problem_id, p.slug AS problem_slug, p.title AS problem_title, p.difficulty, p.topic, s.status, s.execution_time_ms, s.submitted_at FROM submissions s JOIN problems p ON p.problem_id = s.problem_id WHERE s.user_id = ? AND s.status IN (${completed}) ORDER BY s.submitted_at DESC, s.submission_id DESC LIMIT 5`, [userId]);
      const activity = await rows(`SELECT UNIX_TIMESTAMP(submitted_at) AS epoch FROM submissions WHERE user_id = ? AND status IN (${completed})`, [userId]);
      const topics = await rows("SELECT topic, COUNT(*) AS total FROM problems GROUP BY topic ORDER BY topic");
      const suggestions = await rows("SELECT p.problem_id, p.slug, p.title, p.difficulty, p.topic FROM problems p WHERE NOT EXISTS (SELECT 1 FROM submissions s WHERE s.user_id = ? AND s.problem_id = p.problem_id AND s.status = 'Accepted') ORDER BY FIELD(p.difficulty, 'Easy', 'Medium', 'Hard'), p.problem_id LIMIT 5", [userId]);
      const solved_by_difficulty = { Easy: 0, Medium: 0, Hard: 0 };
      const topicSolved = new Map();
      for (const problem of solved) { solved_by_difficulty[problem.difficulty]++; topicSolved.set(problem.topic, (topicSolved.get(problem.topic) ?? 0) + 1); }
      const user_stats = { solved_problems: solved.length, total_submissions: number(summary.total), accepted_submissions: number(summary.accepted),
        success_rate_percentage: percent(number(summary.accepted), number(summary.total)), solved_by_difficulty,
        attempted_unsolved: attempts.length };
      return { total_available_problems, difficulty_totals, platform_stats, user_stats, recent_submissions: recent,
        topic_progress: topics.map(row => ({ topic: row.topic, total: number(row.total), solved: topicSolved.get(row.topic) ?? 0 })),
        solved_problems: solved, attempted_problems: attempts, suggested_problems: suggestions,
        activity: activitySummary(activity.map(row => row.epoch), now()) };
    },
  };
}

export const dashboardService = createDashboardService();
