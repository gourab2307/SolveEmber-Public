import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordFeedback } from './authFeedback.js';
test('password hint follows existing character and byte boundaries without imposing new rules', () => {
  assert.equal(passwordFeedback(''), '');
  assert.equal(passwordFeedback('short'), 'Check length');
  assert.equal(passwordFeedback('abcdefgh'), 'Meets length requirement');
  assert.equal(passwordFeedback('LongPassword123'), 'Strong');
  assert.equal(passwordFeedback('é'.repeat(40)), 'Check length');
});
