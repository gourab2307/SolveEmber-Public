import test from 'node:test';
import assert from 'node:assert/strict';
import { drivers } from '../src/judge/drivers/definitions.js';
import { displayInput, displayOutput } from '../src/judge/display-format.js';

test('public values use problem parsers and typed output formatting', () => {
  const twoSum = drivers.get(1);
  assert.equal(displayInput(twoSum, '2 7 11 15\n9'), 'nums = [2, 7, 11, 15]\ntarget = 9');
  assert.equal(displayOutput(twoSum, '0 1'), '[0, 1]');
  assert.equal(displayOutput(twoSum, null), null);
  assert.equal(displayOutput(twoSum, 'not an integer'), 'not an integer');
  assert.match(displayInput(drivers.get(50), '2 2 3\n1 2\n3 4'), /matrix = \[\[1, 2\], \[3, 4\]\]/);
  assert.equal(displayOutput(drivers.get(101), '3 2 1'), '[3, 2, 1]');
});

test('private oracle input displays only the public parameter', () => {
  const oracle = drivers.get(46);
  const shown = displayInput(oracle, '5\n4');
  assert.equal(shown, 'n = 5');
  assert.doesNotMatch(shown, /4/);
  assert.equal(displayInput(oracle, 'private malformed value'), 'Input unavailable');
});
