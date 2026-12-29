export function shortcutAction(event) {
  if (event.key === 'Escape') return 'escape';
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return null;
  if (event.key.toLowerCase() === 's' && !event.shiftKey) return 'save';
  if (event.key === 'Enter') return event.shiftKey ? 'submit' : 'run';
  return null;
}
export function dispatchEditorShortcut(event, actions) {
  const action = shortcutAction(event);
  if (!action) return false;
  if (action === 'escape') { actions.onEscape?.(); return true; }
  event.preventDefault();
  event.stopPropagation();
  if (action === 'save') actions.onSave?.();
  if (action === 'run' && actions.runEnabled) actions.onRun?.();
  if (action === 'submit' && actions.submitEnabled) actions.onSubmit?.();
  return true;
}
