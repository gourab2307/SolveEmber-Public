import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, normalizePreferences, readPreferences, writePreferences } from './workspacePreferences.js';
const memory = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; };

test('editor settings and panel layout restore independently', () => {
  const storage = memory();
  assert.deepEqual(readPreferences(storage), defaults);
  assert.equal(writePreferences(storage, { fontSize: 19, theme: 'vs', tabSize: 2, minimap: true, wordWrap: true }), true);
  assert.equal(writePreferences(storage, { leftPercent: 57, bottomHeight: 310, testsCollapsed: true }), true);
  assert.deepEqual(readPreferences(storage), { fontSize: 19, theme: 'vs', tabSize: 2, minimap: true, wordWrap: true, leftPercent: 57, bottomHeight: 310, testsCollapsed: true });
  assert.equal(normalizePreferences({ fontSize: 99, leftPercent: -2 }).fontSize, 24);
});

test('blocked storage falls back safely', () => {
  const blocked = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.deepEqual(readPreferences(blocked), defaults);
  assert.equal(writePreferences(blocked, { theme: 'vs' }), false);
});
