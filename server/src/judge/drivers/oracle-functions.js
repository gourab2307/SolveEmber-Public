import { scalarInteger } from '../type-helpers.js';

const int32 = value => Number.isInteger(value) && value >= 1 && value <= 2147483647;
export function parseOracleCase(text) {
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 2) throw new Error('Expected n and a server-controlled oracle answer');
  const n = scalarInteger(parts[0]), answer = scalarInteger(parts[1]);
  if (!int32(n) || !int32(answer) || answer > n) throw new Error('Invalid oracle case');
  return { n };
}
export function parseOracleCustom(text) {
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 1) throw new Error('Expected one public integer n');
  const n = scalarInteger(parts[0]);
  if (!int32(n)) throw new Error('Invalid n');
  return { n };
}

const specs = [
  [46, 'first-bad-version', 'firstBadVersion', 'isBadVersion', 'bool isBadVersion(int version);'],
  [56, 'guess-number-higher-or-lower', 'guessNumber', 'guess', 'int guess(int number);'],
];
export const oracleDrivers = specs.map(([id, slug, functionName, oracleName, declaration]) => Object.freeze({
  id, slug, functionName, oracleName, oracle: true, returnType: 'int', parameters: [{ name: 'n', type: 'int' }], parserId: 'hidden-oracle',
  parser: parseOracleCase, customParser: parseOracleCustom, comparison: 'integer',
  call: `int answer = solution.${functionName}(n); cout << (answer == privateAnswer ? to_string(answer) : "__INVALID_ORACLE_ANSWER__");`,
  template: `${declaration}\n\nclass Solution {\npublic:\n    int ${functionName}(int n) {\n\n    }\n};`,
  executionMode: 'function', templateVersion: 2,
}));
