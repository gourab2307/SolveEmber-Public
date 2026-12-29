import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftSaveQueue, draftKey, readDraft, removeDraft, writeDraft } from './drafts.js';
const memory = () => { const data = new Map(); return { getItem:key=>data.get(key)??null, setItem:(key,value)=>data.set(key,value), removeItem:key=>data.delete(key) }; };
test('drafts isolate guests, users, and problems and survive reopening', () => {
  const storage = memory(); const guest = draftKey(null,1), alice = draftKey(7,1), bob = draftKey(8,1), nextProblem = draftKey(7,2);
  for (const [key,code] of [[guest,'guest code'],[alice,'alice code'],[bob,'bob code'],[nextProblem,'second problem']]) assert.equal(writeDraft(storage,key,code),true);
  assert.equal(readDraft(storage,alice),'alice code'); assert.equal(readDraft(storage,bob),'bob code'); assert.equal(readDraft(storage,nextProblem),'second problem');
  assert.equal(removeDraft(storage,alice),true); assert.equal(readDraft(storage,alice),null); assert.equal(readDraft(storage,guest),'guest code');
});
test('debounced drafts flush before navigation and cancel on reset', async () => {
  const storage=memory(), queue=createDraftSaveQueue(storage,20), first=draftKey(7,1), second=draftKey(7,2);
  queue.schedule(first,'initial'); queue.schedule(first,'edited'); assert.equal(queue.flush(),true); queue.schedule(second,'next');
  await new Promise(resolve=>setTimeout(resolve,30)); assert.equal(readDraft(storage,first),'edited'); assert.equal(readDraft(storage,second),'next');
  queue.schedule(first,'discard'); queue.cancel(); assert.equal(readDraft(storage,first),'edited');
});
test('storage failure is handled without losing editor state', () => {
  const broken={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}}; const key=draftKey(null,1);
  assert.equal(readDraft(broken,key),null); assert.equal(writeDraft(broken,key,'code'),false); assert.equal(removeDraft(broken,key),false);
});

test('new template drafts preserve and isolate previous versions', async () => {
  const { versionedDraftKey } = await import('./drafts.js');
  const storage = memory();
  const old = versionedDraftKey(7, 1, 1), current = versionedDraftKey(7, 1, 2), other = versionedDraftKey(8, 1, 2);
  writeDraft(storage, old, 'old stdin code');
  assert.equal(readDraft(storage, current), null);
  writeDraft(storage, current, 'new function code');
  assert.equal(readDraft(storage, old), 'old stdin code');
  assert.equal(readDraft(storage, other), null);
  removeDraft(storage, current);
  assert.equal(readDraft(storage, old), 'old stdin code');
});
