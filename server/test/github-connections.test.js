import test from 'node:test';
import assert from 'node:assert/strict';
import { createGithubConnectionService } from '../src/services/github-connection-service.js';
import { createGithubClient, GithubApiError } from '../src/services/github-client.js';
import { createApp } from '../src/app.js';
import { createSession, SESSION_COOKIE } from '../src/middleware/auth.js';

const settings = { clientId: 'Iv1.test', clientSecret: 'test-secret', callbackUrl: 'http://localhost/api/connections/github/callback', encryptionKey: 'a'.repeat(64) };
function fixture() {
  const states = new Map(), connections = new Map(), selected = new Map();
  let fail = false, revokeCount = 0;
  const store = {
    addState: async item => { states.set(item.hash, item); },
    consumeState: async (hash, userId, jti) => {
      const item = states.get(hash);
      if (!item || item.userId !== userId || item.jti !== jti) return null;
      states.delete(hash);
      return new Date(item.expires).getTime() > Date.now() ? item.verifier : null;
    },
    saveConnection: async item => {
      if ([...connections].some(([owner, value]) => owner !== item.userId && value.githubId === item.githubId)) return { conflict: true };
      if (connections.has(item.userId) && connections.get(item.userId).githubId !== item.githubId) return { conflict: true };
      connections.set(item.userId, { ...item, github_user_id: item.githubId, github_login: item.login, token_encrypted: item.encrypted, token_expires_at: item.expires });
      return { conflict: false };
    },
    connection: async userId => connections.get(userId) ?? null,
    selected: async userId => selected.get(userId) ?? [],
    updateToken: async (userId, encrypted, expires) => Object.assign(connections.get(userId), { token_encrypted: encrypted, token_expires_at: expires }),
    select: async (userId, repo) => { selected.set(userId, [...(selected.get(userId) ?? []), repo]); return true; },
    removeSelected: async (userId, repoId) => { selected.set(userId, (selected.get(userId) ?? []).filter(item => item.id !== repoId)); return true; },
    disconnect: async userId => { selected.delete(userId); return connections.delete(userId); },
  };
  const github = {
    exchange: async () => { if (fail) throw new GithubApiError(503); return { access_token: 'secret-token', refresh_token: 'secret-refresh', expires_in: 28800 }; },
    identity: async () => ({ id: 42, login: 'octocat' }),
    repositories: async () => [{ id: 10, full_name: 'octocat/leetcode-solutions', installation_id: 12, default_branch: 'main' }],
    inspect: async () => ({ compatible: true, solution_count: 1 }),
    revoke: async () => { revokeCount++; },
    revokeToken: async () => { revokeCount++; },
    refresh: async () => ({ access_token: 'new-token', refresh_token: 'new-refresh', expires_in: 28800 }),
  };
  const service = createGithubConnectionService({ store, github, settings });
  const start = async (userId = 1, jti = 'session-a') => new URL(await service.start(userId, jti)).searchParams.get('state');
  return { service, start, states, connections, selected, github, setFail: value => { fail = value; }, revocations: () => revokeCount };
}

test('authorization is PKCE-protected, bound to session and single-use', async () => {
  const f = fixture(), state = await f.start();
  assert.equal(f.states.size, 1);
  const url = new URL(await f.service.start(1, 'session-a'));
  assert.equal(url.origin, 'https://github.com');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('scope'), 'offline_access');
  await assert.rejects(f.service.callback(2, 'session-a', { state, code: 'code' }), /expired|state/);
  await assert.rejects(f.service.callback(1, 'wrong-session', { state, code: 'code' }), /expired|state/);
  assert.deepEqual(await f.service.callback(1, 'session-a', { state, code: 'code' }), { connected: true });
  await assert.rejects(f.service.callback(1, 'session-a', { state, code: 'code' }), /expired|state/);
  assert.equal((await f.service.status(1)).github_login, 'octocat');
  assert.doesNotMatch(JSON.stringify(await f.service.status(1)), /secret-token|secret-refresh|token_encrypted/);
});

test('expired state and authorization denial do not connect', async () => {
  const f = fixture(), expired = await f.start();
  for (const item of f.states.values()) item.expires = new Date(0);
  await assert.rejects(f.service.callback(1, 'session-a', { state: expired, code: 'code' }), /expired/);
  const denied = await f.start();
  assert.deepEqual(await f.service.callback(1, 'session-a', { state: denied, error: 'access_denied' }), { denied: true });
  assert.equal((await f.service.status(1)).connected, false);
});

test('duplicate identity is isolated and selection requires authorized repository', async () => {
  const f = fixture();
  await f.service.callback(1, 'session-a', { state: await f.start(), code: 'code' });
  await assert.rejects(f.service.callback(2, 'session-b', { state: await f.start(2, 'session-b'), code: 'code' }), /already connected/);
  assert.equal(f.revocations(), 1);
  await assert.rejects(f.service.select(1, 99), /not authorized/);
  assert.equal((await f.service.select(1, 10)).full_name, 'octocat/leetcode-solutions');
  assert.equal((await f.service.status(2)).repositories.length, 0);
  assert.equal((await f.service.status(1)).repositories.length, 1);
});

test('missing configuration, provider failure and disconnect behave safely', async () => {
  const f = fixture();
  const missing = createGithubConnectionService({ store: {}, github: {}, settings: { ...settings, encryptionKey: '' } });
  assert.deepEqual(await missing.status(1), { configured: false, connected: false, repositories: [] });
  await assert.rejects(missing.start(1, 'session'), /not configured/);
  const state = await f.start(); f.setFail(true);
  await assert.rejects(f.service.callback(1, 'session-a', { state, code: 'code' }), /GitHub request failed/);
  assert.equal((await f.service.status(1)).connected, false);
  f.setFail(false);
  await f.service.callback(1, 'session-a', { state: await f.start(), code: 'code' });
  assert.equal(await f.service.disconnect(1), true);
  assert.equal(f.revocations(), 1);
  assert.equal((await f.service.status(1)).connected, false);
});

test('provider revocation failure keeps local connection for retry', async () => {
  const f = fixture();
  await f.service.callback(1, 'session-a', { state: await f.start(), code: 'code' });
  f.github.revoke = async () => { throw new GithubApiError(503); };
  await assert.rejects(f.service.disconnect(1), /Could not revoke/);
  assert.equal((await f.service.status(1)).connected, true);
});

test('disconnect cleans up a GitHub grant after an expired refresh token', async () => {
  const f = fixture();
  await f.service.callback(1, 'session-a', { state: await f.start(), code: 'code' });
  f.connections.get(1).token_expires_at = new Date(0);
  f.github.refresh = async () => { throw new GithubApiError(401); };
  f.github.revoke = async () => { throw new GithubApiError(404); };
  assert.equal(await f.service.disconnect(1), true);
  assert.equal((await f.service.status(1)).connected, false);
});

test('repository inspection rejects incompatible and truncated trees', async () => {
  const client = createGithubClient(async () => ({ ok: true, status: 200, json: async () => ({ truncated: true, tree: [
    { type: 'blob', path: '0020-valid-parentheses/README.md' },
    { type: 'blob', path: '0020-valid-parentheses/0020-valid-parentheses.cpp' },
  ] }) }));
  assert.equal((await client.inspect('token', { full_name: 'owner/repo', default_branch: 'main' })).compatible, false);
  const f = fixture();
  await f.service.callback(1, 'session-a', { state: await f.start(), code: 'code' });
  f.github.inspect = async () => ({ compatible: false });
  await assert.rejects(f.service.select(1, 10), /does not contain/);
  assert.equal((await f.service.status(1)).repositories.length, 0);
});

test('repository inspection recognizes the reference LeetHub layout', async () => {
  const client = createGithubClient(async () => ({ ok: true, status: 200, json: async () => ({ truncated: false, tree: [
    { type: 'blob', path: 'README.md' }, { type: 'blob', path: 'stats.json' },
    { type: 'blob', path: '0020-valid-parentheses/README.md' },
    { type: 'blob', path: '0020-valid-parentheses/0020-valid-parentheses.cpp' },
  ] }) }));
  assert.deepEqual(await client.inspect('token', { full_name: 'owner/repo', default_branch: 'main' }),
    { compatible: true, solution_count: 1, has_stats: true, has_topic_index: true });
});

test('GitHub client uses official endpoints and server-side authorization headers', async () => {
  const calls = [];
  const client = createGithubClient(async (url, options) => {
    calls.push({ url, options });
    if (url.includes('access_token')) return { ok: true, status: 200, json: async () => ({ access_token: 'token', refresh_token: 'refresh', expires_in: 28800 }) };
    if (url.endsWith('/user')) return { ok: true, status: 200, json: async () => ({ id: 42, login: 'octocat' }) };
    return { ok: true, status: 200, json: async () => ({ installations: [{ id: 9 }] }) };
  });
  await client.exchange({ ...settings, code: 'code', verifier: 'verifier' });
  await client.identity('token');
  assert.equal(calls[0].url, 'https://github.com/login/oauth/access_token');
  assert.equal(calls[0].options.body.get('code_verifier'), 'verifier');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer token');
  assert.ok(!calls[1].options.headers['X-Client-Secret']);
});

test('connection routes require SolveEmber session and CSRF for changes', async () => {
  const calls = [];
  const service = { status: async userId => { calls.push(userId); return { configured: true, connected: false, repositories: [] }; },
    start: async userId => { calls.push(userId); return 'https://github.com/login/oauth/authorize?state=mock'; } };
  const server = createApp({ sessionVersionLookup: async () => 0,  connections: service }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`, cookie = `${SESSION_COOKIE}=${createSession({ user_id: 7, session_version: 0 })}`;
  try {
    assert.equal((await fetch(base + '/api/connections/github')).status, 401);
    const status = await fetch(base + '/api/connections/github', { headers: { Cookie: cookie } });
    assert.equal(status.status, 200);
    assert.deepEqual(calls, [7]);
    assert.equal((await fetch(base + '/api/connections/github/start', { method: 'POST', headers: { Cookie: cookie } })).status, 403);
    const csrf = await fetch(base + '/api/auth/csrf', { headers: { Cookie: cookie } });
    const token = (await csrf.json()).data.csrfToken;
    const csrfCookie = csrf.headers.getSetCookie()[0].split(';')[0];
    const started = await fetch(base + '/api/connections/github/start', { method: 'POST',
      headers: { Cookie: `${cookie}; ${csrfCookie}`, Origin: 'http://127.0.0.1:5050', 'X-CSRF-Token': token } });
    assert.equal(started.status, 200);
    assert.equal((await started.json()).data.authorization_url.startsWith('https://github.com/'), true);
    assert.deepEqual(calls, [7, 7]);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
