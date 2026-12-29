import test from 'node:test';
import assert from 'node:assert/strict';
import { createGithubDevelopmentService } from '../src/services/github-development-service.js';
import { GithubApiError } from '../src/services/github-client.js';
import { createApp } from '../src/app.js';
import { createSession, SESSION_COOKIE } from '../src/middleware/auth.js';

const sha = n => n.toString(16).padStart(40, '0');
const commit = (n, author = 99, message = `Development commit ${n}`) => ({ sha: sha(n), author: { id: author },
  commit: { message, author: { date: `2026-12-${String(20 + n % 8).padStart(2,'0')}T18:30:00Z` } } });

function fixture() {
  const selected = new Map(), imported = new Map(), calls = [];
  const pages = new Map([[1,[commit(3),commit(2),commit(1, 42)]],[2,[]]]);
  let authorized = true, rateLimited = false;
  const store = {
    ready: async () => true,
    selected: async userId => [...selected.values()].filter(item => item.userId === userId && item.is_selected)
      .map(item => ({ ...item, id: item.id, sync_status: item.status })),
    select: async (userId, repo) => { selected.set(`${userId}:${repo.id}`, { userId, id: repo.id, connection_id: userId,
      github_user_id: 99, github_login: 'owner', full_name: repo.full_name, last_synced_sha: null, is_selected: true, status: 'not_started' }); return true; },
    remove: async (userId, id) => { const item = selected.get(`${userId}:${id}`); if (!item) return false; item.is_selected = false; return true; },
    claim: async (userId, id) => { const item = selected.get(`${userId}:${id}`); if (!item?.is_selected || item.status === 'running') return false; item.status = 'running'; return true; },
    heartbeat: async () => {},
    rename: async (_userId, _id, fullName) => { selected.get(`${_userId}:${_id}`).full_name = fullName; },
    save: async (userId, item, event, leethub) => { const key = `${userId}:${item.id}:${event.sha}`; imported.set(key, { github_repository_id: item.id,
      commit_sha: event.sha, authored_at_epoch: Date.parse(event.commit.author.date)/1000, message_subject: event.commit.message,
      is_leethub_solution: leethub, full_name: item.full_name }); calls.push(['save',key]); },
    finish: async (userId, id, head) => { const item = selected.get(`${userId}:${id}`); item.status = 'complete'; item.last_synced_sha = head; item.last_synced_at = new Date().toISOString(); },
    fail: async (userId, id, error) => { const item = selected.get(`${userId}:${id}`); item.status = 'error'; item.sync_error = error; },
    activity: async userId => [...imported].filter(([key]) => key.startsWith(`${userId}:`)).map(([,item]) => item),
  };
  const connections = {
    repositories: async userId => userId === 7 ? [11,12].map(id => ({ id, full_name: `owner/repo-${id}`, installation_id: 1 })) : [],
    authorizedDevelopmentRepository: async (userId,id) => {
      if (!authorized) throw Object.assign(new Error('revoked'), { status: 403 });
      const item = selected.get(`${userId}:${id}`);
      if (!item?.is_selected) throw Object.assign(new Error('not selected'), { status: 404 });
      return { token: 'mock', repo: { id, full_name: item.full_name }, selected: item };
    },
  };
  const github = { listAuthoredCommits: async (_token, repo, page) => {
    calls.push(['list',repo.id,page]);
    if (rateLimited) throw new GithubApiError(429, { get: name => name === 'retry-after' ? '60' : null });
    return pages.get(page) ?? [];
  } };
  return { service: createGithubDevelopmentService({ store, connections, github, now: () => new Date('2026-12-27T12:00:00Z') }),
    selected, imported, calls, pages, revoke: () => { authorized = false; }, limit: value => { rateLimited = value; } };
}

test('multiple repositories, author filtering, incremental updates and duplicate prevention', async () => {
  const f = fixture();
  await f.service.select(7, 11); await f.service.select(7, 12);
  for (const id of [11,12]) { await f.service.start(7,id); await f.service.waitForIdle(7,id); }
  assert.equal(f.imported.size, 4);
  f.calls.length = 0;
  await f.service.start(7,11); await f.service.waitForIdle(7,11);
  assert.equal(f.calls.filter(item => item[0] === 'save').length, 0);
  f.pages.set(1,[commit(4,99,'Time: 1 ms (90%), Space: 9 MB (75%) - LeetHub'), ...f.pages.get(1)]);
  await f.service.start(7,11); await f.service.waitForIdle(7,11);
  assert.equal(f.imported.size, 5);
  assert.equal((await f.service.summary(7)).leethub_solution_commits, 1);
  assert.equal((await f.service.summary(7)).tracked_repositories, 2);
});

test('empty repository and revoked or rate-limited access do not advance checkpoint', async () => {
  const f = fixture(); await f.service.select(7,11);
  f.pages.set(1,[]);
  await f.service.start(7,11); await f.service.waitForIdle(7,11);
  assert.equal(f.imported.size,0);
  f.pages.set(1,[commit(2)]); f.limit(true);
  await f.service.start(7,11); await f.service.waitForIdle(7,11);
  assert.equal(f.selected.get('7:11').last_synced_sha,null);
  assert.match(f.selected.get('7:11').sync_error,/rate limit/);
  f.limit(false); f.revoke();
  await assert.rejects(f.service.start(7,11), error => error.status === 403);
});

test('selection and analytics stay isolated; deselection preserves stored history', async () => {
  const f = fixture(); await f.service.select(7,11);
  await f.service.start(7,11); await f.service.waitForIdle(7,11);
  assert.equal((await f.service.summary(7)).tracked_commits,2);
  assert.equal((await f.service.summary(8)).tracked_commits,0);
  assert.equal((await f.service.summary(7)).active_days,2);
  await f.service.remove(7,11);
  assert.equal(f.imported.size,2);
  assert.equal((await f.service.status(7)).repositories.length,0);
});

test('pagination and rewritten history replay without duplicate imported commits', async () => {
  const f = fixture(); await f.service.select(7,11);
  f.pages.set(1, Array.from({ length: 100 }, (_, index) => commit(100 - index)));
  f.pages.set(2, [commit(101),commit(1)]);
  await f.service.start(7,11); await f.service.waitForIdle(7,11);
  assert.ok(f.calls.some(item => item[0] === 'list' && item[2] === 2));
  assert.equal(f.imported.size,101);
  f.selected.get('7:11').last_synced_sha = sha(9999);
  await f.service.start(7,11); await f.service.waitForIdle(7,11);
  assert.equal(f.imported.size,101);
});

test('development routes require authentication and CSRF for selection and sync', async () => {
  const calls = [];
  const development = { status: async userId => ({ available: true, repositories: [{ id: 11, userId }] }),
    summary: async userId => ({ available: true, tracked_commits: userId === 7 ? 2 : 0 }),
    select: async (userId, id) => { calls.push(['select',userId,id]); return { selected: true }; },
    remove: async () => ({ removed: true }),
    start: async (userId,id) => { calls.push(['start',userId,id]); return { started: true }; } };
  const server = createApp({ sessionVersionLookup: async () => 0,  development }).listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookie = `${SESSION_COOKIE}=${createSession({ user_id: 7, session_version: 0 })}`;
  try {
    assert.equal((await fetch(base+'/api/development/summary')).status,401);
    assert.equal((await fetch(base+'/api/development/summary',{headers:{Cookie:cookie}}).then(r=>r.json())).data.tracked_commits,2);
    assert.equal((await fetch(base+'/api/development/sync/11',{method:'POST',headers:{Cookie:cookie}})).status,403);
    const csrf = await fetch(base+'/api/auth/csrf',{headers:{Cookie:cookie}});
    const token = (await csrf.json()).data.csrfToken;
    const headers = {Cookie:`${cookie}; ${csrf.headers.getSetCookie()[0].split(';')[0]}`,
      Origin:'http://127.0.0.1:5050','X-CSRF-Token':token,'Content-Type':'application/json'};
    assert.equal((await fetch(base+'/api/development/repositories',{method:'POST',headers,body:JSON.stringify({repository_id:11})})).status,201);
    assert.equal((await fetch(base+'/api/development/sync/11',{method:'POST',headers})).status,202);
    assert.deepEqual(calls,[['select',7,11],['start',7,'11']]);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
