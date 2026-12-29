import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

async function requestWithCheck(databaseCheck, route, executionSettings, quotaCheck) {
  const server = createApp({ sessionVersionLookup: async () => 0, databaseCheck, executionSettings, quotaCheck }).listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}${route}`);
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('API health is independent of database availability', async () => {
  const result = await requestWithCheck(async () => { throw new Error('database unavailable'); }, '/api/health');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { success: true, message: 'CodeBench API is running' });
});

test('database health reports a successful query', async () => {
  const result = await requestWithCheck(async () => true, '/api/health/db');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { success: true, message: 'MySQL connected successfully' });
});

test('database health reports an unavailable database without internal details', async () => {
  const result = await requestWithCheck(async () => { throw new Error('private connection detail'); }, '/api/health/db');
  assert.equal(result.status, 503);
  assert.deepEqual(result.body, { success: false, message: 'Database unavailable' });
  assert.doesNotMatch(JSON.stringify(result.body), /private connection detail/);
});

test('database health treats an unsuccessful query result as unavailable', async () => {
  const result = await requestWithCheck(async () => false, '/api/health/db');
  assert.equal(result.status, 503);
  assert.deepEqual(result.body, { success: false, message: 'Database unavailable' });
});

test('readiness separates application, database, execution configuration and quota storage', async () => {
  const enabled = { enabled: true, provider: 'onlinecompiler' };
  const ready = await requestWithCheck(async () => true, '/api/health/ready', enabled, async () => true);
  assert.equal(ready.status, 200);
  assert.deepEqual(ready.body.checks, { application: 'healthy', database: 'ready', execution: 'configured', quota: 'ready' });
  const noQuota = await requestWithCheck(async () => true, '/api/health/ready', enabled, async () => false);
  assert.equal(noQuota.status, 503); assert.equal(noQuota.body.checks.quota, 'unavailable');
  const noDb = await requestWithCheck(async () => false, '/api/health/ready', { enabled: false });
  assert.equal(noDb.status, 503); assert.equal(noDb.body.checks.execution, 'disabled');
  assert.doesNotMatch(JSON.stringify(noQuota.body), /host|token|secret|password/i);
});
