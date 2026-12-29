import { githubConnectionService, ConnectionError } from './github-connection-service.js';
import { githubClient } from './github-client.js';
import { leethubSyncStore } from './leethub-sync-store.js';
import { isSolutionCommit, readmeMetadata, solutionEvents, topicsFromRootReadme } from './leethub-parser.js';

const jobKey = (userId, repoId) => `${userId}:${repoId}`;
function safeFailure(error) {
  if (error.status === 429 || error.rateLimited || (error.status === 403 && (error.rateLimitRemaining === '0' || error.retryAfter))) {
    const retry = Number(error.retryAfter);
    const reset = Number(error.rateLimitReset);
    const when = Number.isFinite(retry) && retry > 0 ? new Date(Date.now() + retry * 1000)
      : error.retryAfter && Number.isFinite(Date.parse(error.retryAfter)) ? new Date(error.retryAfter)
        : Number.isFinite(reset) && reset > 0 ? new Date(reset * 1000) : null;
    return when && Number.isFinite(when.getTime()) ? `GitHub rate limit reached. Retry after ${when.toISOString()}.`
      : 'GitHub rate limit reached. Please retry later.';
  }
  if (error.status === 401) return 'GitHub access expired or was revoked. Reconnect the account.';
  if (error.status === 403 || error.status === 404) return 'GitHub repository access is no longer available.';
  if (error.message === 'GitHub history exceeds the supported page limit') return error.message;
  return 'Historical synchronization failed. Please retry later.';
}

export function createLeethubSyncService({ store = leethubSyncStore, connections = githubConnectionService, github = githubClient } = {}) {
  const jobs = new Map();
  const starting = new Set();
  async function run(userId, repoId, { token, repo, selected }) {
    let processed = 0, total = 0, headSha = null;
    try {
      const candidates = [];
      let foundCursor = false;
      for (let page = 1; page <= 100; page++) {
        const commits = await github.listCommits(token, repo, page);
        if (page === 1) headSha = commits[0]?.sha ?? null;
        for (const commit of commits) {
          if (commit.sha === selected.last_synced_sha) { foundCursor = true; break; }
          if (isSolutionCommit(commit.commit?.message)) candidates.push(commit.sha);
        }
        await store.progress(userId, repoId, 0, candidates.length);
        if (foundCursor || commits.length < 100) break;
        if (page === 100) throw new Error('GitHub history exceeds the supported page limit');
      }
      total = candidates.length;
      const root = total ? await github.readFile(token, repo, 'README.md') : null;
      const topics = topicsFromRootReadme(root);
      const metadataCache = new Map();
      for (const sha of candidates.reverse()) {
        const commit = await github.commit(token, repo, sha);
        for (const event of solutionEvents(commit)) {
          if (!metadataCache.has(event.folder)) {
            const readme = await github.readFile(token, repo, `${event.folder}/README.md`);
            metadataCache.set(event.folder, { ...readmeMetadata(readme, event.slug),
              topics: topics.get(event.folder.toLowerCase()) ?? [] });
          }
          await store.saveEvent(userId, selected, event, metadataCache.get(event.folder));
        }
        processed++;
        await store.progress(userId, repoId, processed, total);
      }
      await store.finish(userId, repoId, headSha, processed, total);
    } catch (error) {
      await store.fail(userId, repoId, safeFailure(error)).catch(() => {});
    }
  }
  return {
    async status(userId) {
      const available = await store.ready();
      return { available, repositories: available ? await store.statuses(userId) : [] };
    },
    async startDue(userId) {
      if (!await store.ready()) return { started: 0 };
      const cutoff = Date.now() - 15 * 60 * 1000;
      let started = 0;
      for (const selected of await store.statuses(userId)) {
        const last = selected.last_synced_at ? Date.parse(selected.last_synced_at) : 0;
        const attempted = selected.sync_started_at ? Date.parse(selected.sync_started_at) : 0;
        const retryAt = selected.sync_error?.match(/Retry after ([\dTZ:.-]+)\./)?.[1];
        if (selected.sync_status === 'running' || last > cutoff || attempted > cutoff ||
          (retryAt && Date.parse(retryAt) > Date.now())) continue;
        try { if ((await this.start(userId, selected.id)).started) started++; }
        catch (error) {
          // A revoked installation or expired authorization must not stop the dashboard.
          console.error('Automatic LeetHub sync unavailable:', error.status ?? error.code ?? 'unknown');
        }
      }
      return { started };
    },
    async start(userId, repositoryId) {
      if (!Number.isSafeInteger(Number(repositoryId)) || Number(repositoryId) <= 0)
        throw new ConnectionError('Invalid repository ID.');
      const repoId = Number(repositoryId);
      const key = jobKey(userId, repoId);
      if (starting.has(key) || jobs.has(key)) return { started: false, already_running: true };
      starting.add(key);
      try {
        if (!await store.ready()) throw new ConnectionError('Historical sync migration is not applied yet.', 503);
        const authorized = await connections.authorizedRepository(userId, repoId);
        if (!await store.claim(userId, repoId)) return { started: false, already_running: true };
        const job = run(userId, repoId, authorized).finally(() => jobs.delete(key));
        jobs.set(key, job);
        return { started: true };
      } finally { starting.delete(key); }
    },
    waitForIdle: async (userId, repositoryId) => jobs.get(jobKey(userId, repositoryId)),
  };
}

export const leethubSyncService = createLeethubSyncService();
