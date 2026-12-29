import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchEditorShortcut, shortcutAction } from './editorShortcuts.js';
const event = (key, options = {}) => ({ key, ...options, preventDefault() {}, stopPropagation() {} });

test('editor-scoped shortcuts dispatch only enabled actions', () => {
  const called = [];
  const actions = { onSave: () => called.push('save'), onRun: () => called.push('run'), onSubmit: () => called.push('submit'), onEscape: () => called.push('escape'), runEnabled: true, submitEnabled: false };
  assert.equal(dispatchEditorShortcut(event('s', { metaKey: true }), actions), true);
  assert.equal(dispatchEditorShortcut(event('Enter', { ctrlKey: true }), actions), true);
  assert.equal(dispatchEditorShortcut(event('Enter', { ctrlKey: true, shiftKey: true }), actions), true);
  assert.equal(dispatchEditorShortcut(event('Escape'), actions), true);
  assert.deepEqual(called, ['save', 'run', 'escape']);
  actions.submitEnabled = true;
  dispatchEditorShortcut(event('Enter', { metaKey: true, shiftKey: true }), actions);
  assert.equal(called.at(-1), 'submit');
  assert.equal(shortcutAction(event('Enter')), null);
  assert.equal(shortcutAction(event('s', { ctrlKey: true, altKey: true })), null);
});
