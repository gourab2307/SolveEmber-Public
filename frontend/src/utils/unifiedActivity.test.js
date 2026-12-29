import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUnifiedActivity, calendarWeeks, monthLabels } from './unifiedActivity.js';

test('union dates and overlap-safe intensity use platform breakdown without double counting LeetHub', () => {
  const native = { user_stats:{solved_problems:2,solved_by_difficulty:{Easy:1,Medium:1,Hard:0}},
    activity:{active_dates:[{date:'2026-12-26',count:1},{date:'2026-12-27',count:2}],available_years:[2026]},
    recent_submissions:[{submission_id:1,problem_title:'Two Sum',status:'Accepted',submitted_at:'2026-12-27T10:00:00Z'}] };
  const leetcode = { unique_problems:3,difficulty:{Easy:2,Medium:1,Hard:0},
    active_dates:[{date:'2026-12-26',count:1}],recent_solutions:[{commit_sha:'abc',external_problem_id:1,
      title:'Two Sum',difficulty:'Easy',full_name:'owner/repo',original_activity_epoch:1798350000}] };
  const github = { recent_commits:[{repository_id:1,commit_sha:'abc',subject:'LeetHub',full_name:'owner/repo',authored_at_epoch:1798350000},
    {repository_id:1,commit_sha:'old-leethub',subject:'LeetHub older solution',full_name:'owner/repo',authored_at_epoch:1798350001,is_leethub_solution:true},
    {repository_id:2,commit_sha:'def',subject:'Feature',full_name:'owner/dev',authored_at_epoch:1798351000}] };
  const calendar = { available:true,first_date:'2026-12-25',total_contributions:5,
    days:[{date:'2026-12-25',count:1},{date:'2026-12-26',count:3},{date:'2026-12-27',count:1}] };
  const result=buildUnifiedActivity(native,leetcode,github,calendar,'2026-12-27');
  assert.equal(result.activeDays,3);
  assert.equal(result.currentStreak,3);
  assert.equal(result.longestStreak,3);
  assert.equal(result.days.find(day=>day.date==='2026-12-26').intensity,4);
  assert.equal(result.problemLowerBound,3);
  assert.equal(result.nativeSolved,2);
  assert.equal(result.leetcodeSolved,3);
  assert.equal(result.difficulty.Easy.total,3);
  assert.equal(result.recent.filter(item=>item.key.includes('abc')).length,1);
  assert.equal(result.recent.some(item=>item.title==='LeetHub older solution'),false);
  assert.equal(result.recent.some(item=>item.title==='Feature'),true);
});

test('empty and disconnected sources keep real zeros; year boundaries do not merge unrelated days', () => {
  const empty=buildUnifiedActivity({user_stats:{solved_problems:0},activity:{active_dates:[]}},null,null,null,'2026-01-01');
  assert.equal(empty.activeDays,0);
  assert.equal(empty.currentStreak,0);
  const cross=buildUnifiedActivity({activity:{active_dates:[{date:'2025-12-31',count:1}]}},
    {active_dates:[{date:'2026-01-01',count:1}]},null,null,'2026-01-01');
  assert.equal(cross.currentStreak,2);
  assert.equal(cross.activeDays,2);
  assert.equal(buildUnifiedActivity(null,null,null,null,'2026-12-27',2025).currentStreak,0);
});

test('SolveEmber-only, LeetHub-only and GitHub-only accounts use available dates', () => {
  const native={user_stats:{solved_problems:1},activity:{active_dates:[{date:'2026-12-27',count:1}]}};
  const leetcode={unique_problems:2,active_dates:[{date:'2026-12-26',count:2}]};
  const github={available:true,first_date:'2026-12-25',days:[{date:'2026-12-25',count:3}],total_contributions:3};
  const solveOnly=buildUnifiedActivity(native,null,null,null,'2026-12-27');
  const leetOnly=buildUnifiedActivity(null,leetcode,null,null,'2026-12-27');
  const githubOnly=buildUnifiedActivity(null,null,null,github,'2026-12-27');
  assert.deepEqual([solveOnly.activeDays,leetOnly.activeDays,githubOnly.activeDays],[1,1,1]);
  assert.deepEqual([solveOnly.problemLowerBound,leetOnly.problemLowerBound,githubOnly.problemLowerBound],[1,2,0]);
  assert.equal(githubOnly.githubContributions,3);
});

test('month labels leave space at December to January transitions', () => {
  const days=Array.from({length:12},(_,index)=>({date:new Date(Date.UTC(2025,11,28+index)).toISOString().slice(0,10),inRange:true}));
  const weeks=calendarWeeks(days);
  const labels=monthLabels(weeks);
  assert.equal(labels.some(item=>item.label==='Jan'),true);
  assert.equal(labels.some(item=>item.label==='Dec'),false);
});
