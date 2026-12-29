import test from 'node:test';
import assert from 'node:assert/strict';
import { conceptName, conceptDescription, learningReason } from './conceptPresentation.js';

test('beginner copy retains API identity and does not invent mastery', () => {
  const node = { concept_id: 7, slug: 'binary-search-concept', name: 'Binary Search Mechanics', description: 'Original description', status: 'insufficient_data' };
  assert.equal(conceptName(node), 'Binary search');
  assert.match(conceptDescription(node), /halve/);
  assert.equal(node.slug, 'binary-search-concept');
  assert.match(learningReason(node, true), /No completed submission/);
  assert.match(learningReason(node, false), /starting step/);
  assert.equal(conceptName({ slug: 'unknown', name: 'Original' }), 'Original');
});
