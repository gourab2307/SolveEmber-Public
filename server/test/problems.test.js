import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createProblemService } from '../src/services/problem-service.js';
import { createSession, SESSION_COOKIE } from '../src/middleware/auth.js';

async function withServer(service, work) {
  const server = createApp({ sessionVersionLookup: async () => 0,  problems: service }).listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const get = async (path, headers) => {
      const response = await fetch(base + path, { headers });
      return { status: response.status, body: await response.json() };
    };
    await work(get);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

const stub = {
  async list(filters) { return { data: [{ problem_id: 1, title: 'Two Sum' }], count: 1, filters }; },
  async metadata() { return { topics: ['Arrays'], difficulties: ['Easy', 'Medium', 'Hard'] }; },
  async detail(id) { return id === '1' || id === 'two-sum' ? { problem_id: 1, title: 'Two Sum', sample_test_cases: [] } : null; },
};

test('problem listing and metadata preserve frontend response shapes', async () => {
  await withServer(stub, async get => {
    const list = await get('/api/problems');
    assert.equal(list.status, 200);
    assert.equal(list.body.count, 1);
    assert.equal(list.body.data[0].title, 'Two Sum');
    const metadata = await get('/api/problems/metadata');
    assert.equal(metadata.status, 200);
    assert.deepEqual(metadata.body.data.topics, ['Arrays']);
  });
});

test('difficulty, title search, topic, and pagination are passed to the service', async () => {
  await withServer(stub, async get => {
    const result = await get('/api/problems?difficulty=Medium&search=Search&topic=Searching&page=2&limit=25');
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.filters, { topic: 'Searching', difficulty: 'Medium', search: 'Search', page: 2, limit: 25, userId: null });
  });
});

test('authenticated list receives only the verified session user ID', async () => {
  await withServer(stub, async get => {
    const cookie = `${SESSION_COOKIE}=${createSession({ user_id: 7, session_version: 0 })}`;
    assert.equal((await get('/api/problems', { Cookie: cookie })).body.filters.userId, 7);
    assert.equal((await get('/api/problems')).body.filters.userId, null);
  });
});

test('accepted submissions produce solved status; guests receive no personal status', async () => {
  const statements = [];
  const query = async (sql, params) => {
    statements.push({ sql, params });
    if (sql.startsWith('SELECT COUNT(*)')) return [[{ count: 1 }]];
    return [[{ problem_id: 1, title: 'Two Sum', is_solved: sql.includes('EXISTS(') ? 1 : 0,
      user_attempts: sql.includes('EXISTS(') ? 2 : 0, acceptance_rate: 50 }]];
  };
  const service = createProblemService(query);
  assert.equal((await service.list({ userId: 7 })).data[0].is_solved, true);
  assert.equal((await service.list({ userId: null })).data[0].is_solved, false);
  assert.deepEqual(statements.find(item => item.sql.includes('EXISTS(')).params, [7, 7]);
});

test('problem detail accepts ID and slug and reports a missing problem', async () => {
  await withServer(stub, async get => {
    assert.equal((await get('/api/problems/1')).body.data.title, 'Two Sum');
    assert.equal((await get('/api/problems/two-sum')).body.data.title, 'Two Sum');
    assert.deepEqual(await get('/api/problems/999'), { status: 404, body: { error: 'Problem not found' } });
  });
});

test('invalid identifiers and filters return HTTP 400', async () => {
  await withServer(stub, async get => {
    for (const route of ['/api/problems/0', '/api/problems/1.5', '/api/problems/bad_slug',
      '/api/problems?difficulty=Unknown', '/api/problems?page=2', '/api/problems?limit=201&page=1',
      '/api/problems?search=', '/api/problems?other=1']) {
      assert.equal((await get(route)).status, 400, route);
    }
  });
});

test('database failures return a generic response', async () => {
  const failed = { ...stub, async list() { throw Object.assign(new Error('private database detail'), { code: 'DB_TEST' }); },
    async detail() { throw Object.assign(new Error('private database detail'), { code: 'DB_TEST' }); } };
  await withServer(failed, async get => {
    for (const route of ['/api/problems', '/api/problems/1']) {
      const response = await get(route);
      assert.equal(response.status, 503);
      assert.doesNotMatch(JSON.stringify(response.body), /private database detail/);
    }
  });
});

test('service queries select only public fields and sample test cases', async () => {
  const statements = [];
  const query = async (sql, params) => {
    statements.push({ sql, params });
    if (sql.includes('COUNT(*)')) return [[{ count: 1 }]];
    if (sql.includes('FROM test_cases')) return [[{ test_case_id: 1, input_data: 'sample', expected_output: 'answer' }]];
    if (sql.includes('FROM problems WHERE')) return [[{ problem_id: 1, title: 'Two Sum', starter_code_cpp: '// TODO' }]];
    return [[{ problem_id: 1, title: 'Two Sum' }]];
  };
  const service = createProblemService(query);
  await service.list({ difficulty: 'Easy', search: 'two_%', page: 1, limit: 10 });
  const detail = await service.detail('1');
  assert.equal(detail.sample_test_cases.length, 1);
  assert.ok(statements.every(item => !/SELECT\s+\*/i.test(item.sql)));
  assert.ok(statements.every(item => !item.sql.includes('starter_code,')));
  assert.match(statements.find(item => item.sql.includes('FROM test_cases')).sql, /is_sample = 1/);
  assert.ok(statements.every(item => !/reference_solution|solution_code/i.test(item.sql)));
  assert.deepEqual(statements.find(item => item.sql.includes('COUNT(*)')).params, ['Easy', '%two\\_\\%%']);
});

test('pagination uses bounded numeric SQL literals compatible with TiDB', async () => {
  const statements = [];
  const service = createProblemService(async (sql, params) => {
    statements.push({ sql, params });
    return sql.startsWith('SELECT COUNT(*)') ? [[{ count: 200 }]] : [[]];
  });
  await service.list({ page: 2, limit: 20, userId: null });
  const pageQuery = statements[1];
  assert.match(pageQuery.sql, /LIMIT 20 OFFSET 20$/);
  assert.deepEqual(pageQuery.params, []);
  await assert.rejects(service.list({ page: 1, limit: '20', userId: null }), /Invalid pagination/);
});
