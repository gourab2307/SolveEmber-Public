import { integers, lines, scalarInteger } from '../type-helpers.js';

const int32 = value => {
  if (value < -2147483648 || value > 2147483647) throw new Error('Integer outside C++ int range');
  return value;
};
const integerLine = line => integers(line).map(int32);
const oneList = text => {
  const rows = lines(text);
  if (rows.length !== 1) throw new Error('Expected one list');
  return integerLine(rows[0]);
};
const listAndInteger = text => {
  const rows = lines(text);
  if (rows.length !== 2) throw new Error('Expected a list and integer');
  return [integerLine(rows[0]), int32(scalarInteger(rows[1]))];
};
const twoLists = text => {
  const rows = lines(text);
  if (rows.length !== 2) throw new Error('Expected two lists');
  return rows.map(integerLine);
};
const cycle = text => {
  const [values, pos] = listAndInteger(text);
  if (pos < -1 || pos >= values.length) throw new Error('Invalid cycle position');
  return [values, pos];
};
const intersection = text => {
  const rows = lines(text);
  if (rows.length !== 3) throw new Error('Expected two lists and an intersection marker');
  const a = integerLine(rows[0]), b = integerLine(rows[1]);
  const marker = rows[2].trim();
  if (marker === 'null') return [a, b, null];
  const value = int32(scalarInteger(marker)), first = a.indexOf(value), second = b.indexOf(value);
  if (first < 0 || second < 0 || a.lastIndexOf(value) !== first || b.lastIndexOf(value) !== second ||
      JSON.stringify(a.slice(first)) !== JSON.stringify(b.slice(second))) throw new Error('Ambiguous shared tail');
  return [a, b, value];
};
const deleteNode = text => {
  const [values, value] = listAndInteger(text);
  const index = values.indexOf(value);
  if (index < 0 || index === values.length - 1 || values.lastIndexOf(value) !== index) throw new Error('Ambiguous node reference');
  return [values, value];
};
const listArray = text => {
  const rows = lines(text), count = scalarInteger(rows.shift() ?? '');
  if (count < 0 || rows.length !== count) throw new Error('Invalid list count');
  return rows.map(integerLine);
};

const nodeComment = `/**
 * Definition for singly-linked list.
 * struct ListNode {
 *     int val;
 *     ListNode *next;
 *     ListNode(int x) : val(x), next(nullptr) {}
 * };
 */`;
const specs = [
  [71, 'insertion-sort-list', 'insertionSortList', 'ListNode*', [['head', 'ListNode*']], 'list', 'values'],
  [101, 'reverse-linked-list', 'reverseList', 'ListNode*', [['head', 'ListNode*']], 'list', 'values'],
  [102, 'middle-of-the-linked-list', 'middleNode', 'ListNode*', [['head', 'ListNode*']], 'list', 'middle'],
  [103, 'linked-list-cycle', 'hasCycle', 'bool', [['head', 'ListNode*']], 'cycle', 'boolean'],
  [104, 'linked-list-cycle-ii', 'detectCycle', 'ListNode*', [['head', 'ListNode*']], 'cycle', 'cycle-entry'],
  [105, 'remove-nth-node-from-end', 'removeNthFromEnd', 'ListNode*', [['head', 'ListNode*'], ['n', 'int']], 'list-int', 'values'],
  [106, 'merge-two-sorted-lists', 'mergeTwoLists', 'ListNode*', [['list1', 'ListNode*'], ['list2', 'ListNode*']], 'two-lists', 'values'],
  [107, 'palindrome-linked-list', 'isPalindrome', 'bool', [['head', 'ListNode*']], 'list', 'boolean'],
  [108, 'intersection-of-two-linked-lists', 'getIntersectionNode', 'ListNode*', [['headA', 'ListNode*'], ['headB', 'ListNode*']], 'intersection', 'shared-entry'],
  [109, 'reorder-list', 'reorderList', 'void', [['head', 'ListNode*']], 'list', 'permutation'],
  [110, 'odd-even-linked-list', 'oddEvenList', 'ListNode*', [['head', 'ListNode*']], 'list', 'permutation'],
  [111, 'delete-node-in-a-linked-list', 'deleteNode', 'void', [['node', 'ListNode*']], 'delete-node', 'delete-node'],
  [112, 'remove-duplicates-from-sorted-list', 'deleteDuplicates', 'ListNode*', [['head', 'ListNode*']], 'list', 'values'],
  [113, 'remove-duplicates-from-sorted-list-ii', 'deleteDuplicates', 'ListNode*', [['head', 'ListNode*']], 'list', 'empty-zero'],
  [114, 'rotate-list', 'rotateRight', 'ListNode*', [['head', 'ListNode*'], ['k', 'int']], 'list-int', 'values'],
  [115, 'swap-nodes-in-pairs', 'swapPairs', 'ListNode*', [['head', 'ListNode*']], 'list', 'permutation'],
  [116, 'partition-list', 'partition', 'ListNode*', [['head', 'ListNode*'], ['x', 'int']], 'list-int', 'values'],
  [118, 'reverse-nodes-in-k-group', 'reverseKGroup', 'ListNode*', [['head', 'ListNode*'], ['k', 'int']], 'list-int', 'permutation'],
  [119, 'merge-k-sorted-lists', 'mergeKLists', 'ListNode*', [['lists', 'vector<ListNode*>&']], 'list-array', 'values'],
];

const parse = (kind, text) => {
  if (kind === 'list') return [oneList(text)];
  if (kind === 'list-int') return listAndInteger(text);
  if (kind === 'two-lists') return twoLists(text);
  if (kind === 'cycle') return cycle(text);
  if (kind === 'intersection') return intersection(text);
  if (kind === 'delete-node') return deleteNode(text);
  return [listArray(text)];
};

export const linkedListDrivers = specs.map(([id, slug, functionName, returnType, args, parserId, resultKind]) => {
  const parameters = args.map(([name, type]) => ({ name, type }));
  const names = parameters.map(item => item.name).join(', ');
  const signature = parameters.map(item => `${item.type} ${item.name}`).join(', ');
  const call = resultKind === 'boolean' ? `cout << boolalpha << solution.${functionName}(${names});`
    : resultKind === 'cycle-entry' ? `ListNode* answer = solution.${functionName}(${names}); cout << (answer == entry ? (entry ? to_string(entry->val) : "null") : "__INVALID_IDENTITY__");`
      : resultKind === 'shared-entry' ? `ListNode* answer = solution.${functionName}(${names}); cout << (answer == shared ? (shared ? to_string(shared->val) : "null") : "__INVALID_IDENTITY__");`
        : resultKind === 'middle' ? `ListNode* answer = solution.${functionName}(${names}); if (answer == (nodes.empty() ? nullptr : nodes[nodes.size()/2])) emitList(answer); else cout << "__INVALID_IDENTITY__";`
          : resultKind === 'delete-node' ? `solution.${functionName}(${names}); emitDeleted(head, node, original, successorValue);`
            : resultKind === 'permutation' ? returnType === 'void'
              ? `solution.${functionName}(${names}); emitPermutation(head, original);`
              : `auto answer = solution.${functionName}(${names}); emitPermutation(answer, original);`
              : `auto answer = solution.${functionName}(${names}); emitList(answer);`;
  return Object.freeze({ id, slug, functionName, returnType, parameters, parserId, linked: true,
    parser: text => {
      const values = parse(parserId, text);
      if (parserId === 'cycle') return { head: values[0], pos: values[1] };
      if (parserId === 'intersection') return { headA: values[0], headB: values[1], intersectVal: values[2] };
      if (parserId === 'delete-node') return { head: values[0], node: values[1] };
      return Object.fromEntries(parameters.map((parameter, index) => [parameter.name, values[index]]));
    },
    comparison: resultKind === 'boolean' ? 'boolean' : resultKind === 'cycle-entry' || resultKind === 'shared-entry' ? 'string' : resultKind === 'empty-zero' ? 'empty-zero-vector' : 'vector',
    call, template: `${nodeComment}\n\nclass Solution {\npublic:\n    ${returnType} ${functionName}(${signature}) {\n\n    }\n};`,
    executionMode: 'function', templateVersion: 2 });
});
