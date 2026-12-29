import test from 'node:test';
import assert from 'node:assert/strict';
import { isSolutionCommit, performanceFromMessage, readmeMetadata, solutionEvents, solutionFromPath, topicsFromRootReadme } from '../src/services/leethub-parser.js';
import { createLeethubSyncService } from '../src/services/leethub-sync-service.js';
import { createLeethubAnalyticsService } from '../src/services/leethub-analytics-service.js';
import { createGithubClient, GithubApiError } from '../src/services/github-client.js';
import { createApp } from '../src/app.js';
import { createSession, SESSION_COOKIE } from '../src/middleware/auth.js';

const sha = number => number.toString(16).padStart(40, '0');
const message = 'Time: 1 ms (90%), Space: 9.5 MB (75%) - LeetHub';
const makeCommit = (number, path, date = '2026-12-26T18:30:00Z') => ({
  sha: sha(number), commit: { message, author: { date } },
  files: [{ filename: path, status: 'added' }],
});

test('LeetHub metadata extracts solutions and ignores README, stats and topic updates', () => {
  const path = '0020-valid-parentheses/0020-valid-parentheses.cpp';
  assert.deepEqual(solutionFromPath(path), { external_problem_id: 20, slug: 'valid-parentheses', folder: '0020-valid-parentheses', language: 'C++' });
  assert.equal(solutionFromPath('stats.json'), null);
  for (const value of ['Create README - LeetHub', 'Update README - Topic Tags', 'Updated stats']) assert.equal(isSolutionCommit(value), false);
  assert.equal(isSolutionCommit(message), true);
  assert.deepEqual(performanceFromMessage(message), { runtime_ms: 1, memory_mb: 9.5 });
  assert.deepEqual(readmeMetadata('<h2><a href="/">20. Valid Parentheses</a></h2><h3>Easy</h3>', 'valid-parentheses'),
    { title: 'Valid Parentheses', difficulty: 'Easy' });
  assert.deepEqual(topicsFromRootReadme('## Stack\n| [0020-valid-parentheses](link) |\n## String\n| [0020-valid-parentheses](link) |').get('0020-valid-parentheses'), ['Stack','String']);
  assert.equal(solutionEvents({ ...makeCommit(1, 'README.md') }).length, 0);
  assert.equal(solutionEvents(makeCommit(2, path))[0].original_activity_epoch, Date.parse('2026-12-26T18:30:00Z') / 1000);
});

function fixture() {
  const records = new Map(), events = new Set(), states = new Map(), calls = [];
  let blocked = false, blockedStatus = 403, rateLimit = false, gate = null;
  const selected = { id: 12, connection_id: 5, installation_id: 9, full_name: 'owner/leet-repo', last_synced_sha: null,
    last_synced_at: null, sync_started_at: null };
  const commits = [makeCommit(2, '0021-merge-two-sorted-lists/0021-merge-two-sorted-lists.cpp'),
    { sha: sha(3), commit: { message: 'Updated stats' } },
    makeCommit(1, '0020-valid-parentheses/0020-valid-parentheses.cpp', '2026-12-25T18:29:00Z')];
  const store = {
    ready: async () => true,
    statuses: async userId => userId === 7 ? [{ ...selected, sync_status: states.get(7) ?? 'not_started', imported_problems: records.size }] : [],
    claim: async (userId, repoId) => { if (userId !== 7 || repoId !== 12 || states.get(7) === 'running') return false; states.set(7, 'running'); return true; },
    progress: async (_userId, _repoId, processed, total) => calls.push(['progress', processed, total]),
    saveEvent: async (userId, _selected, event, metadata) => {
      assert.equal(userId, 7);
      records.set(event.external_problem_id, metadata);
      const key = `${event.external_problem_id}:${event.commit_sha}`;
      const fresh = !events.has(key); events.add(key); return fresh;
    },
    finish: async (_userId, _repoId, head, processed, total) => { selected.last_synced_sha = head; selected.last_synced_at = new Date().toISOString(); states.set(7, 'complete'); calls.push(['finish', processed, total]); },
    fail: async (_userId, _repoId, error) => { states.set(7, 'error'); calls.push(['fail', error]); },
  };
  const connections = { authorizedRepository: async (userId, repoId) => {
    if (userId !== 7 || repoId !== 12 || blocked) throw Object.assign(new Error('Unauthorized repository'), { status: blocked ? blockedStatus : 403 });
    return { token: 'never-displayed', repo: { id: 12, full_name: 'owner/leet-repo' }, selected };
  } };
  const github = {
    listCommits: async (_token, _repo, page) => {
      calls.push(['list', page]);
      if (rateLimit) throw new GithubApiError(429, { get: name => name === 'retry-after' ? '30' : null });
      return page === 1 ? commits : [];
    },
    commit: async (_token, _repo, commitSha) => { calls.push(['commit']); if (gate) await gate; return commits.find(item => item.sha === commitSha); },
    readFile: async (_token, _repo, path) => { calls.push(['file', path]); return path === 'README.md'
      ? '## Stack\n| [0020-valid-parentheses](link) |'
      : `<h2>20. ${path.includes('0020') ? 'Valid Parentheses' : 'Merge Two Sorted Lists'}</h2><h3>Easy</h3>`; },
  };
  const service = createLeethubSyncService({ store, connections, github });
  return { service, records, events, states, calls, selected, setBlocked: (value, status = 403) => { blocked = value; blockedStatus = status; },
    setRateLimit: value => { rateLimit = value; }, setGate: value => { gate = value; }, commits };
}

test('sync imports unique problems and attempts, then repeats without duplicate requests or rows', async () => {
  const f = fixture();
  assert.deepEqual(await f.service.start(7, 12), { started: true });
  await f.service.waitForIdle(7, 12);
  assert.equal(f.records.size, 2);
  assert.equal(f.events.size, 2);
  assert.equal(f.states.get(7), 'complete');
  assert.equal(f.calls.filter(call => call[0] === 'commit').length, 2);
  assert.equal(f.calls.filter(call => call[0] === 'file').length, 3);
  f.calls.length = 0;
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.events.size, 2);
  assert.equal(f.calls.filter(call => call[0] === 'commit').length, 0);
  assert.equal(f.calls.filter(call => call[0] === 'file').length, 0);
});

test('incremental sync processes new solutions only and retains the previous checkpoint after failure', async () => {
  const f = fixture();
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  const oldHead = f.selected.last_synced_sha;
  f.commits.unshift(makeCommit(5, '0022-generate-parentheses/0022-generate-parentheses.cpp'),
    makeCommit(8, '0025-reverse-nodes-in-k-group/0025-reverse-nodes-in-k-group.cpp'),
    { sha: sha(4), commit: { message: 'Update README - Topic Tags' } });
  f.calls.length = 0;
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.records.size, 4);
  assert.equal(f.events.size, 4);
  assert.equal(f.calls.filter(call => call[0] === 'commit').length, 2);
  assert.equal(f.selected.last_synced_sha, sha(5));
  f.commits.unshift(makeCommit(6, '0023-merge-k-sorted-lists/0023-merge-k-sorted-lists.cpp'));
  f.setRateLimit(true);
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.selected.last_synced_sha, sha(5));
  f.setRateLimit(false);
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.selected.last_synced_sha, sha(6));
  assert.notEqual(oldHead, f.selected.last_synced_sha);
});

test('automatic sync checks freshness before GitHub access and remains user scoped', async () => {
  const f = fixture();
  f.selected.last_synced_at = new Date().toISOString();
  assert.deepEqual(await f.service.startDue(7), { started: 0 });
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await f.service.startDue(8), { started: 0 });
  f.selected.last_synced_at = new Date(Date.now() - 16 * 60 * 1000).toISOString();
  assert.deepEqual(await f.service.startDue(7), { started: 1 });
  await f.service.waitForIdle(7, 12);
  assert.equal(f.states.get(7), 'complete');
  assert.deepEqual(await f.service.startDue(7), { started: 0 });
});

test('rewritten history replays idempotently and preserves imported activity', async () => {
  const f = fixture();
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  const firstCount = f.events.size;
  f.commits.unshift(makeCommit(7, '0024-swap-nodes-in-pairs/0024-swap-nodes-in-pairs.cpp'));
  f.selected.last_synced_sha = sha(9999);
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.events.size, firstCount + 1);
  assert.equal(f.selected.last_synced_sha, sha(7));
});

test('expired authorization does not start an automatic job', async () => {
  const f = fixture();
  f.setBlocked(true, 401);
  assert.deepEqual(await f.service.startDue(7), { started: 0 });
  assert.equal(f.events.size, 0);
  assert.equal(f.selected.last_synced_sha, null);
});

test('multiple solution commits for one problem keep distinct attempts and one problem', async () => {
  const f = fixture();
  const path = '0020-valid-parentheses/0020-valid-parentheses.cpp';
  f.commits.splice(0, f.commits.length, makeCommit(2, path), makeCommit(1, path, '2026-12-25T18:29:00Z'));
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.records.size, 1);
  assert.equal(f.events.size, 2);
});

test('concurrent sync is bounded and unauthorized users cannot claim or import', async () => {
  const f = fixture();
  let release;
  f.setGate(new Promise(resolve => { release = resolve; }));
  assert.equal((await f.service.start(7, 12)).started, true);
  assert.deepEqual(await f.service.start(7, 12), { started: false, already_running: true });
  release(); await f.service.waitForIdle(7, 12);
  await assert.rejects(f.service.start(8, 12), /Unauthorized repository/);
  assert.equal((await f.service.status(8)).repositories.length, 0);
});

test('rate limits stop the job and preserve a retry path', async () => {
  const f = fixture(); f.setRateLimit(true);
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.states.get(7), 'error');
  assert.match(f.calls.find(call => call[0] === 'fail')[1], /rate limit.*Retry after/);
  f.setRateLimit(false);
  await f.service.start(7, 12); await f.service.waitForIdle(7, 12);
  assert.equal(f.states.get(7), 'complete');
});

test('missing migration blocks sync before repository access or writes', async () => {
  let accessed = false, claimed = false;
  const service = createLeethubSyncService({ store: { ready: async () => false,
    claim: async () => { claimed = true; return true; } },
  connections: { authorizedRepository: async () => { accessed = true; } }, github: {} });
  assert.deepEqual(await service.status(7), { available: false, repositories: [] });
  await assert.rejects(service.start(7, 12), /migration is not applied/);
  assert.equal(accessed, false);
  assert.equal(claimed, false);
});

test('paginated history finds older solution commits', async () => {
  const f = fixture();
  f.commits.splice(0, f.commits.length, ...Array.from({ length: 100 }, (_, index) =>
    ({ sha: sha(1000 - index), commit: { message: 'Updated stats' } })));
  const older = makeCommit(4, '0020-valid-parentheses/0020-valid-parentheses.cpp');
  // A second fixture supplies a 100-entry first page and a solution on page two.
  const calls = [];
  const store = { ready: async () => true, claim: async () => true, progress: async () => {}, saveEvent: async () => true,
    finish: async () => calls.push('finish'), fail: async error => { throw error; } };
  const github = { listCommits: async (_token, _repo, page) => { calls.push(page); return page === 1 ? f.commits : page === 2 ? [older] : []; },
    commit: async () => older, readFile: async () => '<h2>20. Valid Parentheses</h2><h3>Easy</h3>' };
  const service = createLeethubSyncService({ store, connections: { authorizedRepository: async () => ({ token: 'token',
    repo: { full_name: 'owner/repo' }, selected: { id: 12, connection_id: 5, last_synced_sha: null } }) }, github });
  await service.start(7, 12); await service.waitForIdle(7, 12);
  assert.deepEqual(calls, [1, 2, 'finish']);
});

test('analytics isolate users, deduplicate problems and respect Kolkata midnight', async () => {
  const early = Date.parse('2026-12-26T18:29:00Z') / 1000;
  const late = Date.parse('2026-12-26T18:30:00Z') / 1000;
  const query = async (sql, params) => {
    assert.deepEqual(params, [7]);
    if (sql.includes('FROM external_problems WHERE')) return [[
      { external_problem_id: 20, difficulty: 'Easy', topics_json: '["Stack"]' },
      { external_problem_id: 20, difficulty: 'Easy', topics_json: '["String"]' },
      { external_problem_id: 21, difficulty: 'Medium', topics_json: '[]' },
    ]];
    if (sql.includes('SELECT original_activity_epoch FROM')) return [[{ original_activity_epoch: early }, { original_activity_epoch: late }, { original_activity_epoch: late }]];
    return [[]];
  };
  const service = createLeethubAnalyticsService(query, { ready: async () => true }, () => new Date('2026-12-27T12:00:00Z'));
  const result = await service.summary(7);
  assert.equal(result.unique_problems, 2);
  assert.equal(result.recorded_solution_commits, 3);
  assert.deepEqual(result.difficulty, { Easy: 1, Medium: 1, Hard: 0 });
  assert.deepEqual(result.active_dates.map(item => item.date), ['2026-12-26', '2026-12-27']);
  assert.equal(result.active_dates[1].count, 2);
  assert.deepEqual(result.topics.map(item => item.topic), ['Stack', 'String']);
});

test('GitHub history client handles commit pagination and rate headers', async () => {
  const calls = [];
  const client = createGithubClient(async (url) => {
    calls.push(url);
    if (url.includes('/commits/') && /[?&]page=1(?:&|$)/.test(url)) return { ok: true, status: 200, json: async () => ({ sha: sha(1), files: Array.from({ length: 100 }, (_, i) => ({ filename: `file${i}` })) }) };
    if (url.includes('/commits/') && /[?&]page=2(?:&|$)/.test(url)) return { ok: true, status: 200, json: async () => ({ files: [{ filename: 'last' }] }) };
    return { ok: false, status: 429, headers: { get: name => name === 'retry-after' ? '60' : null } };
  });
  const result = await client.commit('token', { full_name: 'owner/repo' }, sha(1));
  assert.equal(result.files.length, 101);
  await assert.rejects(client.listCommits('token', { full_name: 'owner/repo' }, 1),
    error => error.status === 429 && error.retryAfter === '60');
  assert.equal(calls.length, 3);
});

test('sync and imported dashboard routes require the owner session and CSRF', async () => {
  const calls = [];
  const sync = { status: async userId => ({ available: true, repositories: [{ id: 12, user_id: userId }] }),
    start: async (userId, repoId) => { calls.push([userId, repoId]); return { started: true }; } };
  const analytics = { summary: async userId => ({ available: true, unique_problems: userId === 7 ? 2 : 0 }) };
  const server = createApp({ sessionVersionLookup: async () => 0,  leethubSync: sync, leethubAnalytics: analytics }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`, cookie = `${SESSION_COOKIE}=${createSession({ user_id: 7, session_version: 0 })}`;
  try {
    assert.equal((await fetch(base + '/api/connections/github/sync')).status, 401);
    assert.equal((await fetch(base + '/api/dashboard/leetcode')).status, 401);
    const status = await fetch(base + '/api/connections/github/sync', { headers: { Cookie: cookie } });
    assert.equal((await status.json()).data.repositories[0].user_id, 7);
    const dashboard = await fetch(base + '/api/dashboard/leetcode', { headers: { Cookie: cookie } });
    assert.equal((await dashboard.json()).data.unique_problems, 2);
    assert.equal((await fetch(base + '/api/connections/github/sync/12', { method: 'POST', headers: { Cookie: cookie } })).status, 403);
    const csrf = await fetch(base + '/api/auth/csrf', { headers: { Cookie: cookie } });
    const token = (await csrf.json()).data.csrfToken;
    const started = await fetch(base + '/api/connections/github/sync/12', { method: 'POST', headers: {
      Cookie: `${cookie}; ${csrf.headers.getSetCookie()[0].split(';')[0]}`,
      Origin: 'http://127.0.0.1:5050', 'X-CSRF-Token': token } });
    assert.equal(started.status, 202);
    assert.deepEqual(calls, [[7, '12']]);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
