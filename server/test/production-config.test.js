import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { readAppConfig } from '../src/config/env.js';
import { databaseConnectionOptions, databasePoolOptions, createConnectionRecycler } from '../src/config/database.js';

const production = {
  NODE_ENV: 'production', PORT: '10000', FRONTEND_ORIGIN: 'https://solveember.example', API_ORIGIN: 'https://solveember.example',
  JWT_SECRET: 'fixture-secret-with-more-than-32-characters', DB_HOST: 'database.example', DB_NAME: 'codebench_cpp',
  DB_USER: 'fixture_user', DB_PASSWORD: 'fixture_password', DB_SSL: 'true', GITHUB_ENABLED: 'false', JUDGE0_ENABLED: 'false',
};

test('production requires same-origin HTTPS, strong session secret and remote TLS database', () => {
  const config = readAppConfig(production);
  assert.equal(config.host, '0.0.0.0'); assert.equal(config.port, 10000);
  assert.deepEqual([config.database.connectionLimit, config.database.queueLimit], [5, 20]);
  assert.equal(config.database.connectionMaxAgeMs, 300000);
  assert.equal(config.oracleExecutionEnabled, false);
  for (const patch of [
    { NODE_ENV: 'prod' }, { JUDGE0_ENABLED: 'yes' },
    { JWT_SECRET: 'short' }, { FRONTEND_ORIGIN: 'http://solveember.example' },
    { API_ORIGIN: 'https://other.example' }, { API_ORIGIN: 'https://solveember.example/' },
    { DB_HOST: '127.0.0.1' }, { DB_PASSWORD: '' }, { DB_SSL: 'false' }, { HOST: '127.0.0.1' },
    { DB_CONNECTION_MAX_AGE_MS: '0' },
  ]) assert.throws(() => readAppConfig({ ...production, ...patch }));
  const local = readAppConfig({});
  assert.equal(local.host, '127.0.0.1'); assert.equal(local.oracleExecutionEnabled, true);
  assert.deepEqual([local.database.connectionLimit, local.database.queueLimit, local.database.ssl], [10, 0, false]);
});

test('GitHub and OnlineCompiler production configuration is validated only when enabled', () => {
  const github = { GITHUB_ENABLED: 'true', GITHUB_APP_CLIENT_ID: 'fixture-id', GITHUB_APP_CLIENT_SECRET: 'fixture-secret',
    GITHUB_APP_CALLBACK_URL: 'https://solveember.example/api/connections/github/callback', GITHUB_TOKEN_ENCRYPTION_KEY: 'a'.repeat(64) };
  assert.equal(readAppConfig({ ...production, ...github }).github.enabled, true);
  assert.throws(() => readAppConfig({ ...production, ...github, GITHUB_TOKEN_ENCRYPTION_KEY: 'bad' }));
  assert.throws(() => readAppConfig({ ...production, ...github, GITHUB_APP_CALLBACK_URL: 'http://localhost/callback' }));
  const compiler = { JUDGE0_ENABLED: 'true', JUDGE0_PROVIDER: 'onlinecompiler', JUDGE0_BASE_URL: 'https://api.onlinecompiler.io/api/judge0', JUDGE0_AUTH_TOKEN: 'fixture-token' };
  assert.equal(readAppConfig({ ...production, ...compiler }).nodeEnv, 'production');
  assert.throws(() => readAppConfig({ ...production, ...compiler, JUDGE0_AUTH_TOKEN: '' }));
  assert.throws(() => readAppConfig({ ...production, ...compiler, JUDGE0_QUOTA_DAILY_USER_JOBS: '0' }));
  assert.equal(readAppConfig({ ...production, ORACLE_EXECUTION_ENABLED: 'true' }).oracleExecutionEnabled, true);
});

test('remote pool uses certificate verification and optional CA; local pool stays plaintext', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'solveember-ca-'));
  try {
    const certificate = path.join(directory, 'ca.pem'); await writeFile(certificate, 'fixture-ca');
    const config = readAppConfig({ ...production, DB_SSL_CA_PATH: certificate });
    const options = databasePoolOptions(config.database);
    assert.equal(options.ssl.rejectUnauthorized, true);
    assert.equal(options.ssl.verifyIdentity, true);
    assert.equal(options.ssl.ca, 'fixture-ca');
    assert.equal(options.connectionLimit, 5);
    assert.equal(databaseConnectionOptions(config.database).ssl.rejectUnauthorized, true);
    assert.equal(databaseConnectionOptions(config.database).ssl.verifyIdentity, true);
    assert.equal(databaseConnectionOptions(config.database).ssl.ca, 'fixture-ca');
    assert.equal(databaseConnectionOptions(config.database).multipleStatements, false);
    assert.equal(databaseConnectionOptions(config.database).connectionLimit, undefined);
    assert.equal(databasePoolOptions(readAppConfig({}).database).ssl, undefined);
    assert.throws(() => readAppConfig({ ...production, DB_SSL_CA_PATH: path.join(directory, 'missing.pem') }));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('TiDB connection recycling retires expired sockets only outside active work', async () => {
  let clock = 0;
  const pool = new EventEmitter();
  const sockets = [];
  pool.getConnection = async () => {
    const socket = sockets.find(item => !item.destroyed && !item.checkedOut) ?? (() => {
      const fresh = { destroyed: false, checkedOut: false };
      sockets.push(fresh); pool.emit('connection', fresh); return fresh;
    })();
    socket.checkedOut = true;
    return { connection: socket, release() { socket.checkedOut = false; }, destroy() { socket.destroyed = true; socket.checkedOut = false; } };
  };
  const recycler = createConnectionRecycler(pool, 300000, () => clock);
  const first = await recycler.acquire();
  clock = 300001;
  assert.equal(first.connection.destroyed, false, 'active transaction must retain its socket');
  recycler.release(first);
  assert.equal(first.connection.destroyed, true);
  const second = await recycler.acquire();
  assert.notEqual(second.connection, first.connection);
  recycler.release(second);
  clock = 600002;
  const third = await recycler.acquire();
  assert.notEqual(third.connection, second.connection, 'stale idle socket is retired before checkout');
  recycler.release(third);
  assert.equal(sockets.filter(item => !item.destroyed).length, 1);
});
