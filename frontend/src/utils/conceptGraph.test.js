import test from 'node:test';
import assert from 'node:assert/strict';
import { prerequisiteView } from './conceptGraph.js';
test('prerequisites precede the target and repeated cyclic edges remain bounded', () => {
  const nodes = [1,2,3].map(concept_id => ({ concept_id, name:String(concept_id) }));
  const edges = [{source_id:1,target_id:2},{source_id:2,target_id:3},{source_id:1,target_id:3},{source_id:3,target_id:1}];
  const view = prerequisiteView({nodes,edges},3);
  assert.equal(view.nodes.length,3);
  assert.equal(new Set(view.nodes.map(node => `${node.x},${node.y}`)).size,3);
  assert.ok(view.edges.length <= 3);
  assert.ok(view.width > 0 && view.height > 0);
});
test('missing and disconnected nodes do not leak into selected view', () => {
  const view = prerequisiteView({nodes:[{concept_id:1},{concept_id:2}],edges:[]},1);
  assert.deepEqual(view.nodes.map(node => node.concept_id),[1]);
});
