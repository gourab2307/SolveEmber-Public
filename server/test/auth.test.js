import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { createAuthService } from '../src/services/auth-service.js';
import { config } from '../src/config/env.js';

const origin = 'http://127.0.0.1:5050';

function fakeAuthService() {
  const users = new Map();
  let nextId = 1;
  const query = async (sql, params) => {
    if (sql.startsWith('SELECT user_id FROM users WHERE email')) {
      const user = [...users.values()].find(row => row.email === params[0]);
      return [user ? [{ user_id: user.user_id }] : []];
    }
    if (sql.startsWith('INSERT INTO users')) {
      const [name, email, password_hash] = params;
      const user_id = nextId++;
      users.set(user_id, { user_id, name, email, password_hash, session_version: 0, auth_provider: 'local', account_status: 'active', created_at: '2026-12-24' });
      return [{ insertId: user_id }];
    }
    if (sql.includes('WHERE email = ?')) {
      const user = [...users.values()].find(row => row.email === params[0]);
      return [user ? [{ ...user }] : []];
    }
    if (sql.startsWith('UPDATE users SET name = ?')) {
      const user = users.get(params[1]);
      if (!user || user.account_status !== 'active') return [{ affectedRows: 0 }];
      user.name = params[0];
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('UPDATE users SET password_hash = ?')) {
      const [password_hash, userId, version, oldHash] = params;
      const user = users.get(userId);
      if (!user || user.session_version !== version || user.password_hash !== oldHash) return [{ affectedRows: 0 }];
      user.password_hash = password_hash;
      user.session_version += 1;
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('auth_provider = \'local\' AND account_status')) {
      const user = users.get(params[0]);
      return [user ? [{ ...user }] : []];
    }
    if (sql.includes('WHERE user_id = ?')) {
      const user = users.get(params[0]);
      return [user ? [{ ...user, password_hash: undefined }] : []];
    }
    throw new Error('Unexpected query');
  };
  return { service: createAuthService(query), users };
}

async function withClient(work) {
  const data = fakeAuthService();
  const pending = new Map();
  const emailOtp = { ready: async () => true, startRegistration: async input => { const challenge_id = crypto.randomUUID(); pending.set(challenge_id, input); return { challenge_id, masked_email: 'a***@example.com', expires_in_seconds: 300, resend_in_seconds: 60 }; }, verify: async ({ challengeId, code }) => { if (code !== '123456') throw new Error('invalid'); const input = pending.get(challengeId); if (!input) throw new Error('invalid'); pending.delete(challengeId); return data.service.register(input); }, notifyPasswordChanged: async () => true };
  const server = createApp({ auth: data.service, emailOtp }).listen(0, '127.0.0.1');
  const cookies = new Map();
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    async function request(path, options = {}) {
      const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
      const response = await fetch(base + path, { ...options, headers: { ...(cookie ? { Cookie: cookie } : {}), ...options.headers } });
      for (const setCookie of response.headers.getSetCookie()) {
        const [pair] = setCookie.split(';');
        const [name, value] = pair.split('=');
        if (value && !/Max-Age=0/i.test(setCookie)) cookies.set(name, value);
        else cookies.delete(name);
      }
      return { status: response.status, body: await response.json(), setCookies: response.headers.getSetCookie() };
    }
    async function post(path, body, headers = {}) {
      const csrf = await request('/api/auth/csrf');
      assert.equal(csrf.status, 200);
      return request(path, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.body.data.csrfToken, ...headers }, body: JSON.stringify(body) });
    }
    async function register(input = registration) { const started = await post('/api/auth/registration/start', input); if (started.status !== 202) return started; return post('/api/auth/registration/verify', { challenge_id: started.body.data.challenge_id, code: '123456' }); }
    await work({ request, post, register, cookies, users: data.users });
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

const registration = { name: 'Ada Lovelace', email: ' Ada@Example.COM ', password: 'safe-password-123' };

test('legacy direct registration cannot bypass email verification', async () => {
  await withClient(async ({ post, users }) => {
    assert.equal((await post('/api/auth/register', registration)).status, 503);
    assert.equal(users.size, 0);
  });
});

test('registration normalizes email, hashes password, sets HttpOnly cookie, and excludes hash', async () => {
  await withClient(async ({ register, users }) => {
    const result = await register();
    assert.equal(result.status, 201);
    assert.equal(result.body.data.user.email, 'ada@example.com');
    assert.ok(result.setCookies.some(cookie => /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie)));
    assert.doesNotMatch(JSON.stringify(result.body), /password_hash|safe-password-123/);
    assert.match(users.get(1).password_hash, /^\$2/);
  });
});

test('duplicate registration does not create another account', async () => {
  await withClient(async ({ post, register, users }) => {
    assert.equal((await register()).status, 201);
    assert.equal((await post('/api/auth/registration/start', { ...registration, email: 'ada@example.com' })).status, 202);
    assert.equal(users.size, 1);
  });
});

test('invalid email and short password are rejected', async () => {
  await withClient(async ({ post, users }) => {
    assert.equal((await post('/api/auth/registration/start', { ...registration, email: 'bad-email' })).status, 400);
    assert.equal((await post('/api/auth/registration/start', { ...registration, password: 'short' })).status, 400);
    assert.equal(users.size, 0);
  });
});

test('login rejects incorrect password and restores a valid session', async () => {
  await withClient(async ({ post, request, register }) => {
    await register();
    assert.equal((await post('/api/auth/login', { email: 'ada@example.com', password: 'wrong' })).status, 401);
    const login = await post('/api/auth/login', { email: ' ADA@EXAMPLE.COM ', password: registration.password });
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.email, 'ada@example.com');
    const restored = await request('/api/auth/me');
    assert.equal(restored.status, 200);
    assert.equal(restored.body.data.name, 'Ada Lovelace');
    assert.doesNotMatch(JSON.stringify(restored.body), /password_hash/);
  });
});

test('protected profile rejects unauthenticated, invalid, and expired sessions', async () => {
  await withClient(async ({ request, cookies }) => {
    assert.equal((await request('/api/auth/me')).status, 401);
    cookies.set('codebench_session', 'invalid.jwt.value');
    assert.equal((await request('/api/auth/me')).status, 401);
    const expired = jwt.sign({ user_id: 1 }, config.jwtSecret,
      { algorithm: 'HS256', issuer: 'codebench', audience: 'codebench-web', expiresIn: -1 });
    cookies.set('codebench_session', expired);
    assert.equal((await request('/api/auth/me')).status, 401);
  });
});

test('logout clears session and prevents subsequent protected access', async () => {
  await withClient(async ({ post, request, register }) => {
    await register();
    const logout = await post('/api/auth/logout', {});
    assert.equal(logout.status, 200);
    assert.ok(logout.setCookies.some(cookie => cookie.startsWith('codebench_session=') && /Expires=/i.test(cookie)));
    assert.equal((await request('/api/auth/me')).status, 401);
  });
});

test('state-changing requests require a trusted Origin and signed CSRF header', async () => {
  await withClient(async ({ request, users }) => {
    const body = JSON.stringify(registration);
    const csrf = await request('/api/auth/csrf');
    assert.equal((await request('/api/auth/registration/start', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body })).status, 403);
    assert.equal((await request('/api/auth/registration/start', { method: 'POST', headers: { Origin: 'https://other.example', 'X-CSRF-Token': csrf.body.data.csrfToken, 'Content-Type': 'application/json' }, body })).status, 403);
    assert.equal(users.size, 0);
  });
});

test('CSRF tokens are bound to the session and reject tampering', async () => {
  await withClient(async ({ request, cookies, register }) => {
    const csrf = await request('/api/auth/csrf');
    const oldToken = csrf.body.data.csrfToken;
    const registered = await register();
    assert.equal(registered.status, 201);
    const oldSessionToken = await request('/api/auth/logout', { method: 'POST',
      headers: { Origin: origin, 'X-CSRF-Token': oldToken } });
    assert.equal(oldSessionToken.status, 403);
    const freshCsrf = await request('/api/auth/csrf');
    const tampered = freshCsrf.body.data.csrfToken.slice(0, -1) + 'X';
    cookies.set('codebench_csrf', tampered);
    const rejected = await request('/api/auth/logout', { method: 'POST',
      headers: { Origin: origin, 'X-CSRF-Token': tampered } });
    assert.equal(rejected.status, 403);
  });
});

test('profile update is owner-scoped, validated, and CSRF protected', async () => {
  await withClient(async ({ post, request, users, register }) => {
    const anonymousCsrf = await request('/api/auth/csrf');
    assert.equal((await request('/api/auth/profile', { method: 'PATCH', headers: { Origin: origin, 'X-CSRF-Token': anonymousCsrf.body.data.csrfToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'New Name' }) })).status, 401);
    await register();
    const body = JSON.stringify({ name: 'Updated Name' });
    assert.equal((await request('/api/auth/profile', { method: 'PATCH', headers: { Origin: origin, 'Content-Type': 'application/json' }, body })).status, 403);
    const csrf = await request('/api/auth/csrf');
    assert.equal((await request('/api/auth/profile', { method: 'PATCH', headers: { Origin: origin, 'X-CSRF-Token': csrf.body.data.csrfToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'X', user_id: 999 }) })).status, 400);
    const updated = await request('/api/auth/profile', { method: 'PATCH', headers: { Origin: origin, 'X-CSRF-Token': csrf.body.data.csrfToken, 'Content-Type': 'application/json' }, body });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.name, 'Updated Name');
    assert.equal(users.get(1).name, 'Updated Name');
    assert.doesNotMatch(JSON.stringify(updated.body), /password_hash/);
  });
});

test('password change rotates session version and rejects old cookies', async () => {
  await withClient(async ({ post, request, cookies, users, register }) => {
    await register();
    const oldToken = cookies.get('codebench_session');
    assert.equal((await post('/api/auth/change-password', { current_password: 'wrong', new_password: 'new-password-123' })).status, 401);
    assert.equal((await post('/api/auth/change-password', { current_password: registration.password, new_password: 'short' })).status, 400);
    assert.equal((await post('/api/auth/change-password', { current_password: registration.password, new_password: registration.password })).status, 400);
    assert.equal(users.get(1).session_version, 0);
    const changed = await post('/api/auth/change-password', { current_password: registration.password, new_password: 'new-password-123' });
    assert.equal(changed.status, 200);
    assert.equal(users.get(1).session_version, 1);
    assert.doesNotMatch(JSON.stringify(changed.body), /password_hash|new-password-123/);
    const freshToken = cookies.get('codebench_session');
    assert.notEqual(freshToken, oldToken);
    assert.equal((await request('/api/auth/me')).status, 200);
    cookies.set('codebench_session', oldToken);
    assert.equal((await request('/api/auth/me')).status, 401);
    cookies.set('codebench_session', freshToken);
    assert.equal((await request('/api/auth/me')).status, 200);
    assert.equal((await post('/api/auth/login', { email: 'ada@example.com', password: registration.password })).status, 401);
    assert.equal((await post('/api/auth/login', { email: 'ada@example.com', password: 'new-password-123' })).status, 200);
  });
});

test('legacy and mismatched session versions are rejected on personalized routes', async () => {
  await withClient(async ({ post, request, cookies, register }) => {
    await register();
    const legacy = jwt.sign({ user_id: 1 }, config.jwtSecret, { algorithm:'HS256', issuer:'codebench', audience:'codebench-web', expiresIn:'1h' });
    cookies.set('codebench_session', legacy);
    assert.equal((await request('/api/auth/me')).status, 401);
    cookies.set('codebench_session', legacy);
    assert.equal((await request('/api/patterns')).status, 401);
    const mismatched = jwt.sign({ user_id: 1, session_version: 99 }, config.jwtSecret, { algorithm:'HS256', issuer:'codebench', audience:'codebench-web', expiresIn:'1h' });
    cookies.set('codebench_session', mismatched);
    assert.equal((await request('/api/auth/me')).status, 401);
    cookies.set('codebench_session', mismatched);
    assert.equal((await request('/api/dashboard/stats')).status, 401);
  });
});

test('password changes use conditional updates so concurrent attempts cannot both succeed', async () => {
  const { service, users } = fakeAuthService();
  await service.register(registration);
  const attempts = await Promise.all([
    service.changePassword(1, registration.password, 'first-new-password', 0),
    service.changePassword(1, registration.password, 'second-new-password', 0),
  ]);
  assert.equal(attempts.filter(item => item.user).length, 1);
  assert.equal(attempts.filter(item => item.conflict).length, 1);
  assert.equal(users.get(1).session_version, 1);
});

test('password endpoint rejects missing CSRF and arbitrary user IDs', async () => {
  await withClient(async ({ post, request, users, register }) => {
    await register();
    const body = JSON.stringify({ current_password: registration.password, new_password: 'new-password-123' });
    assert.equal((await request('/api/auth/change-password', { method:'POST', headers:{ Origin:origin, 'Content-Type':'application/json' }, body })).status, 403);
    assert.equal((await post('/api/auth/change-password', { current_password: registration.password, new_password:'new-password-123', user_id:999 })).status, 400);
    assert.equal(users.get(1).session_version, 0);
  });
});
