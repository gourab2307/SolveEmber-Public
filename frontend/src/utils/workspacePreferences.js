const key = 'codebench:workspace:v1';
export const defaults = Object.freeze({ fontSize: 15, theme: 'vs-dark', tabSize: 4, wordWrap: false, minimap: false,
  leftPercent: 45, bottomHeight: 220, testsCollapsed: false });
export function normalizePreferences(value = {}) {
  const number = (name, min, max) => Number.isFinite(Number(value[name])) ? Math.min(max, Math.max(min, Number(value[name]))) : defaults[name];
  return { fontSize: number('fontSize', 12, 24), theme: value.theme === 'vs' ? 'vs' : 'vs-dark',
    tabSize: [2, 4, 8].includes(Number(value.tabSize)) ? Number(value.tabSize) : 4,
    wordWrap: value.wordWrap === true, minimap: value.minimap === true,
    leftPercent: number('leftPercent', 28, 68), bottomHeight: number('bottomHeight', 150, 500),
    testsCollapsed: value.testsCollapsed === true };
}
export function readPreferences(storage) { try { return normalizePreferences(JSON.parse(storage?.getItem(key) || '{}')); } catch { return { ...defaults }; } }
export function writePreferences(storage, value) { try { storage?.setItem(key, JSON.stringify(normalizePreferences({ ...readPreferences(storage), ...value }))); return !!storage; } catch { return false; } }
export function browserStorage() { try { return window.localStorage; } catch { return null; } }
