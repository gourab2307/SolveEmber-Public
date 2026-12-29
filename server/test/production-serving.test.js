import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'production';
process.env.HOST = '0.0.0.0';
process.env.FRONTEND_ORIGIN = 'https://solveember.example';
process.env.API_ORIGIN = 'https://solveember.example';
process.env.JWT_SECRET = 'production-serving-test-secret-only-1234567890';
process.env.DB_HOST = 'db.example.test';
process.env.DB_NAME = 'codebench_cpp';
process.env.DB_USER = 'fixture_user';
process.env.DB_PASSWORD = 'fixture-password-only';
process.env.DB_SSL = 'true';
process.env.GITHUB_ENABLED = 'false';
process.env.JUDGE0_ENABLED = 'false';
const { createApp } = await import('../src/app.js');
const { getDriver, setOracleDataVerified } = await import('../src/judge/driver-registry.js');
const { drivers } = await import('../src/judge/drivers/definitions.js');
const { errorHandler } = await import('../src/middleware/errors.js');

test('production serves SPA routes and assets while preserving API, cookies, and CSRF', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'solveember-dist-'));
  await mkdir(path.join(directory, 'assets'));
  await writeFile(path.join(directory, 'index.html'), '<!doctype html><title>SolveEmber</title>');
  await writeFile(path.join(directory, 'assets', 'app-12345678.js'), 'window.test=true');
  const user = { user_id: 1, session_version: 0, name: 'Test User', email: 'test@example.com' };
  const auth = {
    sessionVersion: async () => 0,
    register: async () => ({ user }),
    login: async () => user,
    profile: async () => user,
  };
  const app = createApp({ auth, serveFrontend: true, frontendDirectory: directory });
  const server = app.listen(0, '127.0.0.1');
  try {
    assert.equal(app.get('trust proxy'), 1);
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const route of ['/', '/login', '/register', '/dashboard', '/problems/valid-palindrome']) {
      const response = await fetch(base + route, { headers: { Accept: 'text/html' } });
      assert.equal(response.status, 200, route);
      assert.match(await response.text(), /SolveEmber/);
      assert.match(response.headers.get('cache-control'), /no-cache/);
    }
    const asset = await fetch(base + '/assets/app-12345678.js');
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('cache-control'), /immutable/);
    assert.equal((await fetch(base + '/assets/missing.js', { headers: { Accept: 'text/html' } })).status, 404);
    assert.equal((await fetch(base + '/server/.env', { headers: { Accept: 'text/html' } })).status, 404);
    assert.equal((await fetch(base + '/api/health')).status, 200);
    const missingApi = await fetch(base + '/api/unknown', { headers: { Accept: 'text/html' } });
    assert.equal(missingApi.status, 404);
    assert.match(missingApi.headers.get('content-type'), /json/);

    const csrfResponse = await fetch(base + '/api/auth/csrf');
    const token = (await csrfResponse.json()).data.csrfToken;
    const csrfCookie = csrfResponse.headers.getSetCookie()[0].split(';')[0];
    const registration = await fetch(base + '/api/auth/register', { method: 'POST', headers: { Origin: 'https://solveember.example', Cookie: csrfCookie, 'X-CSRF-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Test User', email: user.email, password: 'test-password' }) });
    assert.equal(registration.status, 503);
    const payload = JSON.stringify({ email: user.email, password: 'test-password' });
    const denied = await fetch(base + '/api/auth/login', { method: 'POST', headers: { Origin: 'https://solveember.example', 'Content-Type': 'application/json' }, body: payload });
    assert.equal(denied.status, 403);
    const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { Origin: 'https://solveember.example', Cookie: csrfCookie, 'X-CSRF-Token': token, 'Content-Type': 'application/json' }, body: payload });
    assert.equal(login.status, 200);
    const sessionCookie = login.headers.getSetCookie().find(value => value.startsWith('codebench_session='));
    assert.match(sessionCookie, /Secure/);
    assert.match(sessionCookie, /HttpOnly/);
    assert.match(sessionCookie, /SameSite=Lax/);
    const restored = await fetch(base + '/api/auth/me', { headers: { Cookie: sessionCookie.split(';')[0] } });
    assert.equal(restored.status, 200);
    assert.equal((await restored.json()).data.user_id, user.user_id);
    const headers = { Origin: 'https://solveember.example', Cookie: csrfCookie, 'X-CSRF-Token': token,
      'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.10' };
    for (let i = 0; i < 10; i++) assert.equal((await fetch(base + '/api/auth/login', { method: 'POST', headers, body: payload })).status, 200);
    assert.equal((await fetch(base + '/api/auth/login', { method: 'POST', headers, body: payload })).status, 429);
    assert.equal((await fetch(base + '/api/auth/login', { method: 'POST', headers: { ...headers, 'X-Forwarded-For': '203.0.113.11' }, body: payload })).status, 200);
    process.env.CODEBENCH_ORACLE_CASES_V1 = 'verified'; setOracleDataVerified(true);
    for (const id of [46, 56]) assert.equal(getDriver(id, drivers.get(id).slug), null);
  } finally {
    setOracleDataVerified(false); delete process.env.CODEBENCH_ORACLE_CASES_V1;
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});

test('development app keeps frontend serving with Vite', async () => {
  const server = createApp({ serveFrontend: false }).listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(base + '/login')).status, 404);
    assert.equal((await fetch(base + '/api/health')).status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('production error responses and logs omit stack and sensitive messages', () => {
  const original = console.error; const logged = [];
  console.error = (...parts) => logged.push(parts.join(' '));
  try {
    let status, body;
    errorHandler(Object.assign(new Error('sensitive fixture detail'), { code: 'FIXTURE_FAILURE' }), {}, {
      headersSent: false, status(value) { status = value; return this; }, json(value) { body = value; },
    }, () => {});
    assert.equal(status, 500);
    assert.deepEqual(body, { error: 'Internal server error' });
    assert.doesNotMatch(logged.join(' '), /sensitive fixture detail|stack/i);
    assert.match(logged.join(' '), /FIXTURE_FAILURE/);
  } finally { console.error = original; }
});
