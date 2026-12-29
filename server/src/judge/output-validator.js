import { getDriver } from './driver-registry.js';
import { integers, longLong, finiteDouble } from './type-helpers.js';
import { parseStringCodec, parseRandomList } from './drivers/corrected-functions.js';
const strictInteger = text => /^-?\d+$/.test(text.trim()) && Number.isSafeInteger(Number(text.trim())) ? Number(text.trim()) : null;
const vector = text => { const trimmed = text.trim(); if (!trimmed) return []; if (!/^-?\d+(?:\s+-?\d+)*$/.test(trimmed)) return null; try { return integers(trimmed); } catch { return null; } };
export function compareTypedOutput(type, expected, actual, { orderIndependent = false } = {}) {
  if (type === 'long-long') { try { return longLong(expected) === longLong(actual); } catch { return false; } }
  if (type === 'double') { try { const a = finiteDouble(expected), b = finiteDouble(actual); return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)); } catch { return false; } }
  if (type === 'long-long-vector') { try { const a = expected.trim().split(/\s+/).map(longLong), b = actual.trim().split(/\s+/).map(longLong); return a.length === b.length && a.every((value, index) => value === b[index]); } catch { return false; } }
  if (type === 'string-vector') return expected.trim().split(/\s+/).join(' ') === actual.trim().split(/\s+/).join(' ');
  if (type === 'matrix-lines') {
    const parse = text => text.trim() ? text.trim().split(/\r?\n/).map(vector) : [];
    const a = parse(expected), b = parse(actual);
    return a.length === b.length && a.every((row, index) => row !== null && b[index] !== null && row.length === b[index].length && row.every((value, column) => value === b[index][column]));
  }
  if (type === 'char-matrix-lines') {
    const parse = text => text.trim() ? text.trim().split(/\r?\n/).map(row => row.trim().split(/\s+/)) : [];
    const a = parse(expected), b = parse(actual);
    return a.length === b.length && a.every((row, index) => row.length === b[index].length && row.every((value, column) => value.length === 1 && value === b[index][column]));
  }
  if (type === 'string') return actual.trim() === expected.trim();
  if (type === 'boolean') return /^(true|false)$/.test(actual.trim()) && actual.trim() === expected.trim();
  if (type === 'integer') { const a = strictInteger(actual), b = strictInteger(expected); return a !== null && b !== null && a === b; }
  if (type === 'vector') {
    const a = vector(actual), b = vector(expected);
    if (!a || !b || a.length !== b.length) return false;
    const left = orderIndependent ? [...a].sort((x, y) => x - y) : a;
    const right = orderIndependent ? [...b].sort((x, y) => x - y) : b;
    return left.every((value, index) => value === right[index]);
  }
  if (type === 'matrix') {
    const parse = text => { try { const rows = JSON.parse(text); return Array.isArray(rows) && rows.every(row => Array.isArray(row) && row.every(Number.isSafeInteger)) ? rows : null; } catch { return null; } };
    const a = parse(actual), b = parse(expected);
    return a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b);
  }
  throw new Error('Unsupported output type');
}
export function validateOutput(problemId, slug, input, expected, actual) {
  const driver = getDriver(problemId, slug); if (!driver) throw new Error('Unsupported function driver');
  const output = actual.trim(), answer = expected.trim();
  if (driver.comparison === 'stateful') return compareTypedOutput(driver.id === 130 ? 'vector' : 'integer', answer, output);
  if (driver.comparison === 'codec-strings' || driver.comparison === 'random-list') {
    try {
      const parse = driver.comparison === 'codec-strings' ? parseStringCodec : parseRandomList;
      return JSON.stringify(parse(answer)) === JSON.stringify(parse(output));
    } catch { return false; }
  }
  if (driver.comparison === 'topological-order') {
    const result = vector(output);
    if (!result) return false;
    const { numCourses, prerequisites } = driver.parser(input);
    const outgoing = Array.from({ length: numCourses }, () => []), indegree = Array(numCourses).fill(0);
    for (const [course, prerequisite] of prerequisites) { outgoing[prerequisite].push(course); indegree[course]++; }
    const ready = indegree.flatMap((degree, index) => degree === 0 ? [index] : []);
    let visited = 0;
    for (let index = 0; index < ready.length; index++) {
      visited++;
      for (const next of outgoing[ready[index]]) if (--indegree[next] === 0) ready.push(next);
    }
    if (visited !== numCourses) return result.length === 0;
    if (result.length !== numCourses || new Set(result).size !== numCourses || result.some(value => value < 0 || value >= numCourses)) return false;
    const position = new Map(result.map((value, index) => [value, index]));
    return prerequisites.every(([course, prerequisite]) => position.get(prerequisite) < position.get(course));
  }
  if (driver.comparison === 'graph-paths') {
    const graph = driver.parser(input).graph;
    const parse = text => text ? text.split(/\r?\n/).map(vector) : [];
    const wanted = answer === '0' ? [] : parse(answer), received = parse(output);
    if (wanted.some(path => !path?.length) || received.some(path => !path?.length)) return false;
    for (const path of received) {
      if (path[0] !== 0 || path.at(-1) !== graph.length - 1 || new Set(path).size !== path.length ||
          path.some((value, index) => value < 0 || value >= graph.length || (index > 0 && !graph[path[index - 1]].includes(value)))) return false;
    }
    const keys = paths => paths.map(path => path.join(',')).sort();
    return new Set(keys(received)).size === received.length && JSON.stringify(keys(wanted)) === JSON.stringify(keys(received));
  }
  if (driver.comparison === 'tree-level') {
    const parse = text => {
      if (!text) return [];
      const tokens = text.split(/\s+/);
      if (tokens[0] === 'null') return tokens.length === 1 ? [] : null;
      let slots = 1;
      for (const token of tokens) {
        if (!slots || (token !== 'null' && !/^-?\d+$/.test(token))) return null;
        slots += token === 'null' ? -1 : 1;
      }
      while (tokens.at(-1) === 'null') tokens.pop();
      return tokens;
    };
    const wanted = parse(answer), received = parse(output);
    return wanted !== null && received !== null && JSON.stringify(wanted) === JSON.stringify(received);
  }
  if (driver.comparison === 'tree-paths') {
    const parse = text => text ? text.split(/\r?\n/).map(row => vector(row)) : [];
    const wanted = answer === '0' ? [] : parse(answer), received = parse(output);
    if (wanted.some(row => !row?.length) || received.some(row => !row?.length)) return false;
    const keys = rows => rows.map(row => row.join(',')).sort();
    return JSON.stringify(keys(wanted)) === JSON.stringify(keys(received));
  }
  if (driver.comparison === 'anagram-groups') {
    const parse = text => text ? text.split(/\r?\n/).map(row => row.trim().split(/\s+/).sort()) : [];
    const canonical = rows => rows.map(row => row.join('\u0000')).sort();
    const received = parse(output), wanted = parse(answer), source = driver.parser(input).strs;
    return JSON.stringify(canonical(received)) === JSON.stringify(canonical(wanted))
      && JSON.stringify(received.flat().sort()) === JSON.stringify([...source].sort());
  }
  if (driver.comparison === 'empty-zero-vector') return compareTypedOutput('vector', answer === '0' ? '' : answer, output);
  if (driver.comparison === 'unordered-triplets') {
    const parse = text => text ? text.split(/\r?\n/).map(vector) : [];
    const wanted = answer === '0' ? [] : parse(answer), received = parse(output);
    if (wanted.some(row => !row || row.length !== 3) || received.some(row => !row || row.length !== 3 || row[0] > row[1] || row[1] > row[2] || row.reduce((sum, value) => sum + value, 0) !== 0)) return false;
    const keys = rows => rows.map(row => row.join(',')).sort();
    return new Set(keys(received)).size === received.length && JSON.stringify(keys(wanted)) === JSON.stringify(keys(received));
  }
  if (driver.comparison === 'longest-palindrome') {
    const source = driver.parser(input).s;
    return output.length === answer.length && source.includes(output) && output === [...output].reverse().join('');
  }
  if (driver.comparison === 'peak-index') {
    const index = strictInteger(output), nums = driver.parser(input).nums;
    return index !== null && index >= 0 && index < nums.length && (index === 0 || nums[index] > nums[index - 1]) && (index === nums.length - 1 || nums[index] > nums[index + 1]);
  }
  if (driver.comparison === 'top-k-frequency') {
    const result = vector(output); if (!result) return false;
    const { nums, k } = driver.parser(input), counts = new Map();
    for (const value of nums) counts.set(value, (counts.get(value) ?? 0) + 1);
    if (result.length !== k || new Set(result).size !== k || result.some(value => !counts.has(value))) return false;
    const selected = new Set(result), leastSelected = Math.min(...result.map(value => counts.get(value)));
    return [...counts].every(([value, frequency]) => selected.has(value) || frequency <= leastSelected);
  }
  if (driver.comparison === 'frequency-sort') {
    const source = driver.parser(input).s, counts = new Map();
    if (output.length !== source.length) return false;
    for (const char of source) counts.set(char, (counts.get(char) ?? 0) + 1);
    const totals = new Map(counts); let last = Infinity;
    for (const char of output) { const count = counts.get(char), frequency = totals.get(char); if (!count || frequency > last) return false; counts.set(char, count - 1); last = frequency; }
    return [...counts.values()].every(count => count === 0);
  }
  if (driver.comparison === 'parity-partition') {
    const result = vector(output); if (!result) return false;
    const nums = driver.parser(input).nums, counts = new Map();
    if (result.length !== nums.length) return false;
    for (const value of nums) counts.set(value, (counts.get(value) ?? 0) + 1);
    let seenOdd = false;
    for (const value of result) { if (value % 2) seenOdd = true; else if (seenOdd) return false; const count = counts.get(value); if (!count) return false; counts.set(value, count - 1); }
    return [...counts.values()].every(count => count === 0);
  }
  if (driver.comparison === 'queue-reconstruction') {
    const rows = output ? output.split(/\r?\n/).map(vector) : [], people = driver.parser(input).people, counts = new Map();
    if (rows.length !== people.length || rows.some(row => !row || row.length !== 2)) return false;
    for (const row of people) { const key = row.join(','); counts.set(key, (counts.get(key) ?? 0) + 1); }
    for (let index = 0; index < rows.length; index++) {
      const [height, k] = rows[index], key = rows[index].join(','), count = counts.get(key);
      if (!count || rows.slice(0, index).filter(row => row[0] >= height).length !== k) return false;
      counts.set(key, count - 1);
    }
    return [...counts.values()].every(count => count === 0);
  }
  if (['boolean', 'integer', 'long-long', 'double', 'vector', 'long-long-vector', 'string-vector', 'string', 'matrix', 'matrix-lines', 'char-matrix-lines'].includes(driver.comparison)) return compareTypedOutput(driver.comparison, answer, output);
  if (driver.comparison === 'two-sum') { const pair = vector(output); if (!pair || pair.length !== 2) return false; const { nums, target } = driver.parser(input); const [a, b] = pair; return a !== b && a >= 0 && b >= 0 && a < nums.length && b < nums.length && nums[a] + nums[b] === target; }
  return false;
}
