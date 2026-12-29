import { useEffect, useRef, useState } from 'react';
import { createDraftSaveQueue, versionedDraftKey, getDraftStorage, readDraft, removeDraft, writeDraft } from '../utils/drafts';

export function useProblemDraft(problemId, userId, starterCode, templateVersion = 1) {
  const key = versionedDraftKey(userId, problemId, templateVersion);
  const storage = getDraftStorage();
  const previousDraft = templateVersion > 1 ? readDraft(storage, versionedDraftKey(userId, problemId, 1)) : null;
  const [code, setCode] = useState(() => readDraft(storage, key) ?? starterCode);
  const [status, setStatus] = useState(storage ? 'Draft ready' : 'Local saving unavailable');
  const queue = useRef(null);
  if (!queue.current) queue.current = createDraftSaveQueue(storage);
  useEffect(() => () => queue.current.flush(false), []);
  const change = next => {
    setCode(next);
    setStatus('Saving...');
    queue.current.schedule(key, next, saved => setStatus(saved ? 'Saved locally' : 'Local saving unavailable'));
  };
  const save = () => {
    queue.current.flush(false);
    const saved = writeDraft(storage, key, code);
    setStatus(saved && storage ? 'Saved locally' : 'Local saving unavailable');
  };
  const reset = () => {
    if (!window.confirm('Reset this draft to the latest C++17 starter code? Your edits for this template will be removed.')) return;
    queue.current.cancel();
    removeDraft(storage, key);
    setCode(starterCode);
    setStatus(storage ? 'Reset to starter code' : 'Local saving unavailable');
  };
  return { code, change, save, reset, status, key, previousDraft };
}
