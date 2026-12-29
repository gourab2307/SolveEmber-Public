import { integers, scalarInteger } from '../type-helpers.js';

const int32 = value => {
  if (!Number.isInteger(value) || value < -2147483648 || value > 2147483647) throw new Error('Invalid C++ integer');
  return value;
};
const rowsOf = text => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
function countRows(text, width) {
  const rows = rowsOf(text), header = integers(rows.shift() ?? '').map(int32);
  if (header.length !== width || header[0] < 0 || header[0] > 10000 || rows.length !== header[0]) throw new Error('Invalid node count or rows');
  return [header, rows];
}
export function parseStringCodec(text) {
  const [header, rows] = countRows(text, 1);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const strs = rows.map(row => {
    if (row === '-') return '';
    if (!/^(?:[0-9a-fA-F]{2})*$/.test(row) || row.length > 200000) throw new Error('Invalid hex string');
    return decoder.decode(Buffer.from(row, 'hex'));
  });
  if (strs.reduce((size, value) => size + Buffer.byteLength(value), 0) > 1000000) throw new Error('String input is too large');
  return { strs };
}
export function parseRandomList(text) {
  const [[count], rows] = countRows(text, 1);
  const nodes = rows.map(row => {
    const pair = integers(row).map(int32);
    if (pair.length !== 2 || pair[1] < -1 || pair[1] >= count) throw new Error('Invalid random pointer');
    return [pair[0], pair[1] < 0 ? null : pair[1]];
  });
  return { nodes };
}
export function parseMultilevel(text) {
  const [[count, headIndex], rows] = countRows(text, 2);
  if (headIndex !== (count ? 0 : -1)) throw new Error('Head must be index zero');
  const nodes = rows.map(row => {
    const triple = integers(row).map(int32);
    if (triple.length !== 3 || triple.slice(1).some(value => value < -1 || value >= count)) throw new Error('Invalid list link');
    return triple;
  });
  const incoming = Array(count).fill(0);
  nodes.forEach(([, next, child]) => { if (next >= 0) incoming[next]++; if (child >= 0) incoming[child]++; });
  if (incoming.some((value, index) => value !== (index === 0 ? 0 : 1))) throw new Error('Every non-head node needs one owner');
  const seen = new Set(), order = [];
  function visit(index) {
    if (index < 0) return;
    if (seen.has(index)) throw new Error('Cyclic list');
    seen.add(index); order.push(nodes[index][0]);
    visit(nodes[index][2]); visit(nodes[index][1]);
  }
  if (count) visit(0);
  if (seen.size !== count) throw new Error('Unreachable node');
  return { headIndex, nodes };
}
const randomComment = `/** Definition for a node with a random pointer.\n * struct RandomNode { int val; RandomNode *next, *random; };\n */`;
const doublyComment = `/** Definition for a multilevel doubly linked node.\n * struct DoublyNode { int val; DoublyNode *prev, *next, *child; };\n */`;
export const correctedDrivers = [
  { id: 41, slug: 'encode-and-decode-strings', className: 'Codec', functionName: 'Codec', returnType: 'class', parameters: [], parserId: 'codec-strings', parser: parseStringCodec, comparison: 'codec-strings',
    call: 'string encoded = solution.encode(strs); if (encoded.size() > 1000000) { cout << "__INVALID_CODEC__"; return 0; } Codec fresh; auto decoded = fresh.decode(encoded); emitCodecStrings(strs, decoded);',
    template: 'class Codec {\npublic:\n    string encode(vector<string>& strs) {\n\n    }\n    vector<string> decode(string data) {\n\n    }\n};' },
  { id: 117, slug: 'copy-list-with-random-pointer', className: 'Solution', functionName: 'copyRandomList', returnType: 'RandomNode*', parameters: [{ name: 'head', type: 'RandomNode*' }], parserId: 'random-list', parser: parseRandomList, comparison: 'random-list',
    call: 'RandomNode* answer = solution.copyRandomList(head); emitRandomCopy(answer, nodes, originalValues, randomIndices);',
    template: `${randomComment}\n\nclass Solution {\npublic:\n    RandomNode* copyRandomList(RandomNode* head) {\n\n    }\n};` },
  { id: 120, slug: 'flatten-multilevel-doubly-linked-list', className: 'Solution', functionName: 'flatten', returnType: 'DoublyNode*', parameters: [{ name: 'head', type: 'DoublyNode*' }], parserId: 'multilevel-list', parser: parseMultilevel, comparison: 'vector',
    call: 'DoublyNode* answer = solution.flatten(head); emitMultilevel(answer, nodes, originalValues, expectedOrder);',
    template: `${doublyComment}\n\nclass Solution {\npublic:\n    DoublyNode* flatten(DoublyNode* head) {\n\n    }\n};` },
].map(driver => Object.freeze({ ...driver, corrected: true, executionMode: 'function', templateVersion: 2 }));
