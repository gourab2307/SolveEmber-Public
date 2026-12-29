import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRuntimeMs, formatRuntimeSeconds, formatMemoryKb, formatPercentValue, progressPercent, plural } from './resultPresentation.js';

test('execution statistics are stable and gracefully handle missing values', () => {
  assert.equal(formatRuntimeMs(1.005), '1.00 ms');
  assert.equal(formatRuntimeSeconds(0.023), '23.00 ms');
  assert.equal(formatRuntimeSeconds(null), '—');
  assert.equal(formatMemoryKb(1536), '1.50 MB');
  assert.equal(formatMemoryKb(512), '512 KB');
  assert.equal(formatMemoryKb(undefined), '—');
});

test('progress keeps useful precision and grammar', () => {
  assert.equal(progressPercent(1, 3), 33.3);
  assert.equal(formatPercentValue(33.333333), '33.3%');
  assert.equal(plural(1, 'case'), 'case');
  assert.equal(plural(2, 'case'), 'cases');
});
