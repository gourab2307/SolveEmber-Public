import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createSession, SESSION_COOKIE } from '../src/middleware/auth.js';
import { activitySummary, createDashboardService } from '../src/services/dashboard-service.js';

const now = new Date('2026-12-24T12:00:00Z');
const epoch = date => Date.parse(date) / 1000;
function fixture() {
  const calls = [];
  const query = async (sql, params) => {
    calls.push({ sql, params });
    const user = params?.[0];
    if (sql.startsWith('SELECT difficulty')) return [[{ difficulty: 'Easy', total: 2 }, { difficulty: 'Medium', total: 1 }]];
    if (sql.startsWith('SELECT topic')) return [[{ topic: 'Arrays', total: 2 }, { topic: 'Trees', total: 1 }]];
    if (sql.includes('SELECT COUNT(*) AS total')) {
      if (!params?.length) return [[{ total: 4, accepted: 2 }]];
      return [[user === 7 ? { total: 3, accepted: 2 } : { total: 0, accepted: 0 }]];
    }
    if (sql.includes('AS epoch')) return [user === 7 ? [{ epoch: epoch('2026-12-22T19:00:00Z') }, { epoch: epoch('2026-12-23T19:00:00Z') }, { epoch: epoch('2026-12-23T20:00:00Z') }] : []];
    if (sql.includes('AS problem_slug')) return [user === 7 ? [{ submission_id: 5, problem_title: 'Two Sum', problem_slug: 'two-sum', status: 'Accepted' }] : []];
    if (sql.includes('ORDER BY FIELD')) return [[{ problem_id: 3, title: 'Three', slug: 'three', difficulty: 'Easy' }]];
    if (sql.includes('AND NOT EXISTS')) return [user === 7 ? [{ problem_id: 2, title: 'Two', difficulty: 'Easy', topic: 'Arrays' }] : []];
    if (sql.includes("s.status = 'Accepted'")) return [user === 7 ? [{ problem_id: 1, title: 'One', difficulty: 'Easy', topic: 'Arrays' }] : []];
    throw new Error(`Unexpected query: ${sql}`);
  };
  return { service: createDashboardService(query, () => now), calls };
}
const listen = async app => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(resolve => server.close(resolve)) };
};

test('dashboard uses verified user identity, isolates data and counts unique solves', async () => {
  const { service, calls } = fixture();
  const app = createApp({ sessionVersionLookup: async () => 0,  dashboard: service });
  const server = await listen(app);
  try {
    const cookie = `${SESSION_COOKIE}=${createSession({ user_id: 7, session_version: 0 })}`;
    const response = await fetch(`${server.base}/api/dashboard/stats?user_id=99`, { headers: { cookie } });
    assert.equal(response.status, 200);
    const data = (await response.json()).data;
    assert.equal(data.user_stats.solved_problems, 1);
    assert.equal(data.user_stats.total_submissions, 3);
    assert.equal(data.user_stats.accepted_submissions, 2);
    assert.equal(data.user_stats.success_rate_percentage, 66.7);
    assert.equal(data.user_stats.attempted_unsolved, 1);
    assert.equal(data.user_stats.solved_by_difficulty.Easy, 1);
    assert.equal(data.total_available_problems, 3);
    assert.equal(data.activity.current_streak, 2);
    assert.equal(data.activity.longest_streak, 2);
    assert.equal(data.activity.active_days, 2);
    assert.deepEqual(data.activity.available_years, [2026]);
    assert.deepEqual(data.activity.active_dates.map(day => day.count), [1, 2]);
    assert.ok(calls.filter(call => call.params?.length).every(call => call.params.every(value => value === 7)));
    assert.ok(calls.filter(call => call.sql.includes('FROM submissions')).every(call => call.sql.includes('status IN') || call.sql.includes("status = 'Accepted'")));
    const progressResponse = await fetch(`${server.base}/api/dashboard/progress`, { headers: { cookie } });
    assert.equal(progressResponse.status, 200);
    assert.equal((await progressResponse.json()).data.user_stats.solved_problems, 1);
  } finally { await server.close(); }
});

test('public dashboard exposes catalog without private records; progress requires auth', async () => {
  const { service, calls } = fixture();
  const server = await listen(createApp({ sessionVersionLookup: async () => 0,  dashboard: service }));
  try {
    const publicResponse = await fetch(`${server.base}/api/dashboard/stats`);
    assert.equal(publicResponse.status, 200);
    const data = (await publicResponse.json()).data;
    assert.equal(data.total_available_problems, 3);
    assert.deepEqual(data.recent_submissions, []);
    assert.equal(data.user_stats.solved_problems, 0);
    assert.equal(calls.some(call => call.params?.length), false);
    assert.equal((await fetch(`${server.base}/api/dashboard/progress`)).status, 401);
  } finally { await server.close(); }
});

test('zero-submission account has accurate empty analytics', async () => {
  const { service } = fixture();
  const data = await service.stats(8);
  assert.equal(data.user_stats.total_submissions, 0);
  assert.equal(data.user_stats.success_rate_percentage, 0);
  assert.equal(data.user_stats.solved_problems, 0);
  assert.equal(data.activity.current_streak, 0);
});

test('streaks use unique Kolkata dates, including midnight boundary', () => {
  const activity = activitySummary([epoch('2026-12-22T18:29:59Z'), epoch('2026-12-22T18:30:00Z'), epoch('2026-12-23T18:30:00Z'), epoch('2026-12-23T19:00:00Z')], now);
  assert.equal(activity.current_streak, 3);
  assert.equal(activity.longest_streak, 3);
  assert.equal(activity.daily_activity.find(day => day.date === '2026-12-23').count, 1);
  assert.equal(activity.daily_activity.find(day => day.date === '2026-12-24').count, 2);
  assert.equal(activity.active_days, 3);
  assert.deepEqual(activity.active_dates.map(day => day.date), ['2026-12-22', '2026-12-23', '2026-12-24']);
  const old = activitySummary([epoch('2026-12-18T20:00:00Z'), epoch('2026-12-19T20:00:00Z')], now);
  assert.equal(old.current_streak, 0);
  assert.equal(old.longest_streak, 2);
});

test('dashboard database errors return a generic response', async () => {
  const server = await listen(createApp({ sessionVersionLookup: async () => 0,  dashboard: { stats: async () => { throw Object.assign(new Error('private'), { code: 'DB_TEST' }); } } }));
  try {
    const response = await fetch(`${server.base}/api/dashboard/stats`);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'Dashboard temporarily unavailable');
  } finally { await server.close(); }
});
