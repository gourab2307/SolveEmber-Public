export const draftKey = (userId, problemId) => `codebench:draft:v1:${userId == null ? 'guest' : `user:${userId}`}:problem:${problemId}`;
export const versionedDraftKey = (userId, problemId, version = 1) => version === 1 ? draftKey(userId, problemId) : `codebench:draft:v${version}:${userId == null ? 'guest' : `user:${userId}`}:problem:${problemId}`;
export function getDraftStorage() { try { return window.localStorage; } catch { return null; } }
export function readDraft(storage, key) { try { return storage?.getItem(key) ?? null; } catch { return null; } }
export function writeDraft(storage, key, code) { try { if (!storage) return false; storage.setItem(key, code); return true; } catch { return false; } }
export function removeDraft(storage, key) { try { if (!storage) return false; storage.removeItem(key); return true; } catch { return false; } }
export function createDraftSaveQueue(storage, delay = 600) {
  let timer;
  let pending;
  return {
    schedule(key, code, onSaved) { if (timer) clearTimeout(timer); pending = { key, code, onSaved }; timer = setTimeout(() => this.flush(), delay); },
    flush(notify = true) { if (timer) clearTimeout(timer); timer = undefined; if (!pending) return true; const { key, code, onSaved } = pending; pending = undefined; const saved = writeDraft(storage, key, code); if (notify) onSaved?.(saved); return saved; },
    cancel() { if (timer) clearTimeout(timer); timer = undefined; pending = undefined; },
  };
}
