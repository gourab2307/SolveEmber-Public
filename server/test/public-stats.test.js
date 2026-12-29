import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

async function withServer(publicStats, work) {
  const server = createApp({ sessionVersionLookup: async () => 0,  publicStats }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try { await work(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('public statistics return only live aggregate counts without authentication', async () => {
  let calls = 0;
  await withServer(async sql => {
    calls++;
    assert.match(sql, /COUNT\(\*\) FROM test_cases/);
    assert.match(sql, /FROM patterns WHERE is_active = 1/);
    return [[{ problems: 200n, patterns: 50n, concepts: 36n, test_cases: 982n }]];
  }, async base => {
    const response = await fetch(`${base}/api/public/stats`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { data: { problems: 200, patterns: 50, concepts: 36, test_cases: 982 } });
    assert.match(response.headers.get('cache-control'), /max-age=60/);
  });
  assert.equal(calls, 1);
});

test('public statistics failures return a generic unavailable response', async () => {
  await withServer(async () => { throw Object.assign(new Error('private database detail'), { code: 'DB_TEST' }); }, async base => {
    const response = await fetch(`${base}/api/public/stats`);
    assert.equal(response.status, 503);
    assert.doesNotMatch(JSON.stringify(await response.json()), /private database detail/);
  });
});
