import { githubConnectionService, ConnectionError } from './github-connection-service.js';
import { githubClient } from './github-client.js';
import { githubDevelopmentStore } from './github-development-store.js';
import { isSolutionCommit } from './leethub-parser.js';
import { activitySummary } from './dashboard-service.js';

function failure(error) {
  if (error.status === 429 || error.rateLimited || error.rateLimitRemaining === '0')
    return error.retryAfter ? `GitHub rate limit reached. Retry after ${error.retryAfter}.` : 'GitHub rate limit reached. Try later.';
  if (error.status === 401) return 'GitHub authorization expired. Reconnect your account.';
  if (error.status === 403 || error.status === 404) return 'Repository access was revoked. Review the GitHub App installation.';
  return 'Development activity sync failed. Please retry later.';
}

export function createGithubDevelopmentService({ store = githubDevelopmentStore, connections = githubConnectionService,
  github = githubClient, now = () => new Date() } = {}) {
  const jobs = new Map();
  const starting = new Set();
  const key = (userId, repoId) => `${userId}:${repoId}`;
  async function run(userId, repoId, { token, repo, selected }) {
    try {
      if (repo.full_name !== selected.full_name) {
        await store.rename(userId, repoId, repo.full_name);
        selected.full_name = repo.full_name;
      }
      let head = null, found = false;
      const commits = [];
      for (let page = 1; page <= 100; page++) {
        const batch = await github.listAuthoredCommits(token, repo, page, selected.github_login);
        if (page === 1) head = batch[0]?.sha ?? null;
        for (const commit of batch) {
          if (commit.sha === selected.last_synced_sha) { found = true; break; }
          if (Number(commit.author?.id) === Number(selected.github_user_id)) commits.push(commit);
        }
        await store.heartbeat(userId, repoId);
        if (found || batch.length < 100) break;
        if (page === 100) throw new Error('GitHub commit history exceeds the supported page limit');
      }
      for (const commit of commits.reverse()) {
        await store.save(userId, selected, commit, isSolutionCommit(commit.commit?.message));
        await store.heartbeat(userId, repoId);
      }
      await store.finish(userId, repoId, head);
    } catch (error) { await store.fail(userId, repoId, failure(error)).catch(() => {}); }
  }
  return {
    async status(userId) {
      const available = await store.ready();
      return { available, repositories: available ? await store.selected(userId) : [] };
    },
    async select(userId, repoId) {
      if (!await store.ready()) throw new ConnectionError('Development activity migration is not applied yet.', 503);
      const repo = (await connections.repositories(userId)).find(item => Number(item.id) === Number(repoId));
      if (!repo) throw new ConnectionError('Repository is not authorized for this GitHub App.', 403);
      await store.select(userId, repo);
      return { selected: true };
    },
    async remove(userId, repoId) {
      if (!await store.ready()) throw new ConnectionError('Development activity migration is not applied yet.', 503);
      return { removed: await store.remove(userId, Number(repoId)) };
    },
    async start(userId, repoId) {
      repoId = Number(repoId);
      if (!Number.isSafeInteger(repoId) || repoId <= 0) throw new ConnectionError('Invalid repository ID.');
      const jobId = key(userId, repoId);
      if (starting.has(jobId) || jobs.has(jobId)) return { started: false, already_running: true };
      starting.add(jobId);
      try {
        if (!await store.ready()) throw new ConnectionError('Development activity migration is not applied yet.', 503);
        const authorized = await connections.authorizedDevelopmentRepository(userId, repoId);
        if (!await store.claim(userId, repoId)) return { started: false, already_running: true };
        const job = run(userId, repoId, authorized).finally(() => jobs.delete(jobId));
        jobs.set(jobId, job);
        return { started: true };
      } finally { starting.delete(jobId); }
    },
    async summary(userId) {
      if (!await store.ready()) return { available: false };
      const [repositories, commits] = await Promise.all([store.selected(userId), store.activity(userId)]);
      const activity = activitySummary(commits.map(row => Number(row.authored_at_epoch)), now(), 'Asia/Kolkata');
      const counts = new Map(repositories.map(repo => [Number(repo.id), { id: repo.id, full_name: repo.full_name, count: 0 }]));
      for (const commit of commits) {
        const item = counts.get(Number(commit.github_repository_id));
        if (item) item.count++;
      }
      const dates = activity.active_dates;
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now());
      const weekly = dates.filter(item => item.date >= new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0,10));
      return { available: true, source: 'Tracked repository commits', timezone: 'Asia/Kolkata',
        tracked_commits: commits.length, leethub_solution_commits: commits.filter(item => item.is_leethub_solution).length,
        tracked_repositories: repositories.length, repository_counts: [...counts.values()],
        active_days: dates.length, current_streak: activity.current_streak, longest_streak: activity.longest_streak,
        active_dates: dates, available_years: activity.available_years, weekly_activity: weekly,
        last_synced_at: repositories.map(item => item.last_synced_at).filter(Boolean).sort().at(-1) ?? null,
        recent_commits: commits.slice(0, 8).map(item => ({ repository_id: item.github_repository_id,
          full_name: item.full_name, commit_sha: item.commit_sha, subject: item.message_subject,
          authored_at_epoch: Number(item.authored_at_epoch), is_leethub_solution: Boolean(item.is_leethub_solution) })) };
    },
    waitForIdle: async (userId, repoId) => jobs.get(key(userId, repoId)),
  };
}

export const githubDevelopmentService = createGithubDevelopmentService();
