import test from 'node:test';
import assert from 'node:assert/strict';
import { activityCalendar, currentWeek, dayInKolkata, difficultySegments } from './dashboardData.js';

test('calendar aligns weekdays and month labels without inventing activity', () => {
  const { weeks, months } = activityCalendar(2026, [{ date: '2026-01-01', count: 2 }], '2026-12-27');
  assert.equal(weeks[0][0].date, '2025-12-29');
  assert.equal(weeks[0][3].date, '2026-01-01');
  assert.equal(weeks[0][3].count, 2);
  assert.equal(weeks[0][2].inYear, false);
  assert.equal(weeks[0][4].count, 0);
  assert.equal(months.length, 12);
  assert.equal(months[0].label, 'Jan');
  assert.equal(weeks.at(-1).at(-1).date, '2027-01-03');
});

test('current week uses Kolkata day and Monday start', () => {
  assert.equal(dayInKolkata(new Date('2026-12-26T19:00:00Z')), '2026-12-27');
  const week = currentWeek([{ date: '2026-12-26', count: 3 }], '2026-12-27');
  assert.deepEqual(week.map(day => day.date), ['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27']);
  assert.equal(week[5].count, 3);
});

test('difficulty ring angles and percentages use database totals', () => {
  const result = difficultySegments({ Easy: 48, Medium: 72, Hard: 8 }, { Easy: 60, Medium: 120, Hard: 20 });
  assert.equal(result.total, 200);
  assert.equal(result.solved, 128);
  assert.ok(Math.abs(result.segments[0].end - 86.4) < 1e-9);
  assert.equal(result.segments[1].percent, 60);
  assert.ok(Math.abs(result.remainingStart - 230.4) < 1e-9);
  assert.equal(difficultySegments({}, {}).remainingStart, 0);
});
