import test from 'node:test';
import assert from 'node:assert/strict';
import { patternState, patternPercent, filterPatterns } from './patternView.js';
test('empty patterns never appear completed and progress is based on mapped problems', () => {
  assert.equal(patternState({ total_questions: 0, solved_count: 0 }), 'Not started');
  assert.equal(patternPercent({ total_questions: 0 }), 0);
  assert.equal(patternState({ total_questions: 2, solved_count: 1 }), 'In progress');
  assert.equal(patternState({ total_questions: 2, solved_count: 2 }), 'Completed');
});
test('search, category and progress filters combine without changing source order', () => {
  const rows = [{ name:'Two Pointers', category:'Arrays', total_questions:2, solved_count:1 }, { name:'Sliding Window', category:'Arrays', total_questions:2, solved_count:0 }, { name:'Tree Traversal', category:'Trees', total_questions:0 }];
  assert.deepEqual(filterPatterns(rows,{search:'two',category:'Arrays',progress:'In progress'}).map(x=>x.name),['Two Pointers']);
  assert.deepEqual(filterPatterns(rows,{progress:'Not started'}).map(x=>x.name),['Sliding Window','Tree Traversal']);
});
