import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../services/api.js';
import { getNavigationCatalog, neighborProblem } from './problemNavigation.js';

test('problem navigation uses one cached catalog and handles boundaries', async () => {
  const original = api.problems.list;
  let calls = 0;
  api.problems.list = async () => { calls++; return { data: [{ problem_id: 3, slug: 'three' }, { problem_id: 1, slug: 'one' }, { problem_id: 2, slug: 'two' }] }; };
  try {
    const [items, again] = await Promise.all([getNavigationCatalog(), getNavigationCatalog()]);
    assert.equal(items, again);
    assert.equal(calls, 1);
    assert.equal(neighborProblem(items, 2, 'previous').slug, 'one');
    assert.equal(neighborProblem(items, 2, 'next').slug, 'three');
    assert.equal(neighborProblem(items, 1, 'previous'), null);
    assert.equal(neighborProblem(items, 2, 'random', () => 0).slug, 'one');
    assert.equal(neighborProblem(items, 2, 'random', () => 0.99).slug, 'three');
  } finally { api.problems.list = original; }
});
