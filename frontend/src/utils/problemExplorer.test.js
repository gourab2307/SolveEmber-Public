import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyProblem, filterProblems, pageSize } from './problemExplorer.js';

const problems = [
  { problem_id: 1, title: 'Two Sum', slug: 'two-sum', difficulty: 'Easy', topic: 'Arrays', is_solved: true, user_attempts: 2 },
  { problem_id: 2, title: 'Valid Palindrome', slug: 'valid-palindrome', difficulty: 'Easy', topic: 'Strings', is_solved: false, user_attempts: 1 },
  { problem_id: 50, title: 'Search a 2D Matrix', slug: 'search-a-2d-matrix', difficulty: 'Medium', topic: 'Matrices', is_solved: false, user_attempts: 0 },
];

test('search accepts IDs and titles; filters keep solved and attempted distinct', () => {
  assert.deepEqual(filterProblems(problems,{search:'50'}).map(item=>item.problem_id),[50]);
  assert.deepEqual(filterProblems(problems,{search:'palindrome'}).map(item=>item.problem_id),[2]);
  assert.deepEqual(filterProblems(problems,{status:'solved'}).map(item=>item.problem_id),[1]);
  assert.deepEqual(filterProblems(problems,{status:'attempted'}).map(item=>item.problem_id),[2]);
  assert.deepEqual(filterProblems(problems,{status:'unattempted'}).map(item=>item.problem_id),[50]);
  assert.deepEqual(filterProblems(problems,{hideSolved:true,difficulty:'Easy'}).map(item=>item.problem_id),[2]);
  assert.equal(pageSize,20);
});

test('daily challenge is deterministic and independent of catalog ordering', () => {
  assert.deepEqual(dailyProblem(problems,'2026-12-27'),dailyProblem([...problems].reverse(),'2026-12-27'));
  assert.equal(dailyProblem([], '2026-12-27'),null);
});
