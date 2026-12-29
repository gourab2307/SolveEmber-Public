import { execute } from '../config/database.js';
import { activitySummary } from './dashboard-service.js';
import { leethubSyncStore } from './leethub-sync-store.js';

const difficultyKeys = ['Easy', 'Medium', 'Hard'];
function parsedTopics(value) {
  try {
    const result = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(result) ? result.filter(topic => typeof topic === 'string').slice(0, 30) : [];
  } catch { return []; }
}

export function createLeethubAnalyticsService(query = execute, syncStore = leethubSyncStore, now = () => new Date()) {
  const rows = async (sql, params) => (await query(sql, params))[0];
  return {
    async summary(userId) {
      if (!await syncStore.ready()) return { available: false };
      const [problems, attempts, recent, syncRows] = await Promise.all([
        rows("SELECT external_problem_id,external_slug,title,difficulty,topics_json FROM external_problems WHERE user_id=? AND platform='leetcode'", [userId]),
        rows("SELECT original_activity_epoch FROM external_solution_activity WHERE user_id=? AND platform='leetcode'", [userId]),
        rows(`SELECT a.original_activity_epoch,a.runtime_ms,a.memory_mb,a.language,a.commit_sha,
          p.external_problem_id,p.external_slug,p.title,p.difficulty,r.full_name
          FROM external_solution_activity a
          JOIN external_problems p ON p.external_problem_record_id=a.external_problem_record_id AND p.user_id=a.user_id
          JOIN github_selected_repositories r ON r.connection_id=a.connection_id AND r.github_repository_id=a.github_repository_id
          WHERE a.user_id=? AND a.platform='leetcode'
          ORDER BY a.original_activity_epoch DESC,a.activity_id DESC LIMIT 5`, [userId]),
        rows(`SELECT DATE_FORMAT(MAX(r.last_synced_at),'%Y-%m-%dT%H:%i:%sZ') AS last_synced_at
          FROM github_selected_repositories r JOIN github_connections c ON c.connection_id=r.connection_id
          WHERE c.user_id=?`, [userId]),
      ]);
      const unique = new Map();
      for (const problem of problems) {
        const id = Number(problem.external_problem_id);
        if (!unique.has(id)) unique.set(id, { ...problem, topics: new Set() });
        const entry = unique.get(id);
        if (!entry.difficulty && problem.difficulty) entry.difficulty = problem.difficulty;
        for (const topic of parsedTopics(problem.topics_json)) entry.topics.add(topic);
      }
      const difficulty = Object.fromEntries(difficultyKeys.map(key => [key, 0]));
      const topics = new Map();
      for (const problem of unique.values()) {
        if (difficultyKeys.includes(problem.difficulty)) difficulty[problem.difficulty]++;
        for (const topic of problem.topics) topics.set(topic, (topics.get(topic) ?? 0) + 1);
      }
      const activity = activitySummary(attempts.map(row => Number(row.original_activity_epoch)), now(), 'Asia/Kolkata');
      return { available: true, source: 'LeetHub GitHub commit timestamps', timezone: 'Asia/Kolkata',
        last_synced_at: syncRows[0]?.last_synced_at ?? null,
        unique_problems: unique.size, recorded_solution_commits: attempts.length, difficulty,
        active_days: activity.active_dates.length, current_streak: activity.current_streak,
        longest_streak: activity.longest_streak, active_dates: activity.active_dates,
        available_years: activity.available_years,
        topics: [...topics].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic)),
        recent_solutions: recent.map(row => ({ external_problem_id: row.external_problem_id, slug: row.external_slug,
          title: row.title, difficulty: row.difficulty, language: row.language, full_name: row.full_name,
          commit_sha: row.commit_sha, original_activity_epoch: Number(row.original_activity_epoch),
          runtime_ms: row.runtime_ms == null ? null : Number(row.runtime_ms),
          memory_mb: row.memory_mb == null ? null : Number(row.memory_mb) })) };
    },
  };
}

export const leethubAnalyticsService = createLeethubAnalyticsService();
