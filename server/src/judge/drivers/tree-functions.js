import { integers, lines, scalarInteger } from '../type-helpers.js';

const int32 = value => {
  if (value < -2147483648 || value > 2147483647) throw new Error('Integer outside C++ int range');
  return value;
};
export function treeValues(line) {
  const tokens = line.trim() ? line.trim().split(/\s+/) : [];
  if (!tokens.length) return [];
  const values = tokens.map(token => token === 'null' ? null : int32(scalarInteger(token)));
  if (values.filter(value => value !== null).length > 10000) throw new Error('Tree is too large');
  if (values[0] === null) {
    if (values.length !== 1) throw new Error('Children after null root');
    return [];
  }
  let slots = 1;
  for (const value of values) {
    if (!slots) throw new Error('Unattached tree node');
    slots += value === null ? -1 : 1;
  }
  while (values.at(-1) === null) values.pop();
  return values;
}
const oneTree = text => {
  const rows = lines(text);
  if (rows.length !== 1) throw new Error('Expected one tree');
  return treeValues(rows[0]);
};
const treeAndInt = text => {
  const rows = lines(text);
  if (rows.length !== 2) throw new Error('Expected a tree and integer');
  return [treeValues(rows[0]), int32(scalarInteger(rows[1]))];
};
const twoTrees = text => {
  const rows = lines(text);
  if (rows.length !== 2) throw new Error('Expected two trees');
  return rows.map(treeValues);
};
const treeReferences = text => {
  const rows = lines(text);
  if (rows.length !== 2) throw new Error('Expected a tree and two node values');
  const root = treeValues(rows[0]), references = integers(rows[1]).map(int32);
  if (references.length !== 2) throw new Error('Expected p and q');
  const present = root.filter(value => value !== null);
  if (new Set(present).size !== present.length || references.some(value => present.filter(item => item === value).length !== 1))
    throw new Error('Node references must be unique and present');
  return [root, ...references];
};
const traversals = text => {
  const rows = lines(text);
  if (rows.length !== 2) throw new Error('Expected preorder and inorder');
  const preorder = integers(rows[0]).map(int32), inorder = integers(rows[1]).map(int32);
  if (preorder.length !== inorder.length || new Set(preorder).size !== preorder.length ||
      JSON.stringify([...preorder].sort((a, b) => a - b)) !== JSON.stringify([...inorder].sort((a, b) => a - b)))
    throw new Error('Traversals must contain the same unique values');
  let cursor = 0;
  const check = (left, right) => {
    if (left >= right) return;
    const value = preorder[cursor++], index = inorder.indexOf(value, left);
    if (index < left || index >= right) throw new Error('Inconsistent traversals');
    check(left, index); check(index + 1, right);
  };
  check(0, inorder.length);
  if (cursor !== preorder.length) throw new Error('Inconsistent traversals');
  return [preorder, inorder];
};

const treeComment = `/**
 * Definition for a binary tree node.
 * struct TreeNode {
 *     int val;
 *     TreeNode *left;
 *     TreeNode *right;
 *     TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
 * };
 */`;
const nextComment = `/**
 * Definition for a binary tree node with next pointers.
 * struct NextNode {
 *     int val;
 *     NextNode *left;
 *     NextNode *right;
 *     NextNode *next;
 *     NextNode(int x) : val(x), left(nullptr), right(nullptr), next(nullptr) {}
 * };
 */`;
const specs = [
  [141, 'maximum-depth-of-binary-tree', 'maxDepth', 'int', [['root', 'TreeNode*']], 'tree', 'integer'],
  [142, 'invert-binary-tree', 'invertTree', 'TreeNode*', [['root', 'TreeNode*']], 'tree', 'tree'],
  [143, 'same-tree', 'isSameTree', 'bool', [['p', 'TreeNode*'], ['q', 'TreeNode*']], 'two-trees', 'boolean'],
  [144, 'symmetric-tree', 'isSymmetric', 'bool', [['root', 'TreeNode*']], 'tree', 'boolean'],
  [145, 'diameter-of-binary-tree', 'diameterOfBinaryTree', 'int', [['root', 'TreeNode*']], 'tree', 'integer'],
  [146, 'balanced-binary-tree', 'isBalanced', 'bool', [['root', 'TreeNode*']], 'tree', 'boolean'],
  [147, 'binary-tree-level-order-traversal', 'levelOrder', 'vector<vector<int>>', [['root', 'TreeNode*']], 'tree', 'matrix-lines'],
  [148, 'binary-tree-right-side-view', 'rightSideView', 'vector<int>', [['root', 'TreeNode*']], 'tree', 'vector'],
  [149, 'lowest-common-ancestor-of-a-bst', 'lowestCommonAncestor', 'TreeNode*', [['root', 'TreeNode*'], ['p', 'TreeNode*'], ['q', 'TreeNode*']], 'tree-refs', 'identity'],
  [150, 'lowest-common-ancestor-of-binary-tree', 'lowestCommonAncestor', 'TreeNode*', [['root', 'TreeNode*'], ['p', 'TreeNode*'], ['q', 'TreeNode*']], 'tree-refs', 'identity'],
  [151, 'validate-binary-search-tree', 'isValidBST', 'bool', [['root', 'TreeNode*']], 'tree', 'boolean'],
  [152, 'kth-smallest-element-in-a-bst', 'kthSmallest', 'int', [['root', 'TreeNode*'], ['k', 'int']], 'tree-int', 'integer'],
  [153, 'binary-tree-zigzag-level-order', 'zigzagLevelOrder', 'vector<vector<int>>', [['root', 'TreeNode*']], 'tree', 'zigzag-flat'],
  [154, 'construct-binary-tree-preorder-inorder', 'buildTree', 'TreeNode*', [['preorder', 'vector<int>&'], ['inorder', 'vector<int>&']], 'pre-in', 'postorder'],
  [155, 'flatten-binary-tree-to-linked-list', 'flatten', 'void', [['root', 'TreeNode*']], 'tree', 'flatten'],
  [156, 'populating-next-right-pointers', 'connect', 'NextNode*', [['root', 'NextNode*']], 'next-tree', 'next-levels'],
  [157, 'path-sum', 'hasPathSum', 'bool', [['root', 'TreeNode*'], ['targetSum', 'int']], 'tree-int', 'boolean'],
  [158, 'path-sum-ii', 'pathSum', 'vector<vector<int>>', [['root', 'TreeNode*'], ['targetSum', 'int']], 'tree-int', 'paths'],
  [159, 'binary-tree-maximum-path-sum', 'maxPathSum', 'int', [['root', 'TreeNode*']], 'tree', 'integer'],
  [160, 'serialize-and-deserialize-binary-tree', 'Codec', 'class', [], 'codec-tree', 'codec'],
];

export const treeDrivers = specs.map(([id, slug, functionName, returnType, args, parserId, resultKind]) => {
  const parameters = args.map(([name, type]) => ({ name, type }));
  const signature = parameters.map(item => `${item.type} ${item.name}`).join(', ');
  const names = parameters.map(item => item.name).join(', ');
  const call = resultKind === 'codec' ? 'auto before = treeTokens(root); string encoded = solution.serialize(root); if (encoded.size() > 1000000) { cout << "__INVALID_TREE__"; return 0; } TreeNode* answer = solution.deserialize(encoded); emitCodecRoundtrip(root, answer, before);'
    : resultKind === 'identity' ? `TreeNode* answer = solution.${functionName}(${names}); cout << (answer == expectedLca ? (answer ? to_string(answer->val) : "null") : "__INVALID_IDENTITY__");`
      : resultKind === 'flatten' ? `solution.${functionName}(${names}); emitFlattened(root, original);`
        : resultKind === 'next-levels' ? `NextNode* answer = solution.${functionName}(${names}); emitNextLevels(answer, root, levels, topology);`
          : resultKind === 'postorder' ? `TreeNode* answer = solution.${functionName}(${names}); emitPostorder(answer, preorder, inorder);`
            : resultKind === 'tree' ? `TreeNode* answer = solution.${functionName}(${names}); emitTree(answer);`
              : resultKind === 'matrix-lines' || resultKind === 'paths' ? `auto answer = solution.${functionName}(${names}); printMatrix(answer);`
                : resultKind === 'vector' ? `auto answer = solution.${functionName}(${names}); printVector(answer);`
                  : resultKind === 'zigzag-flat' ? `auto answer = solution.${functionName}(${names}); bool first = true; for (auto& level : answer) for (int value : level) { if (!first) cout << ' '; first = false; cout << value; }`
                    : resultKind === 'boolean' ? `cout << boolalpha << solution.${functionName}(${names});`
                      : `cout << solution.${functionName}(${names});`;
  const template = resultKind === 'codec' ? `${treeComment}\n\nclass Codec {\npublic:\n    string serialize(TreeNode* root) {\n\n    }\n    TreeNode* deserialize(string data) {\n\n    }\n};`
    : `${resultKind === 'next-levels' ? nextComment : treeComment}\n\nclass Solution {\npublic:\n    ${returnType} ${functionName}(${signature}) {\n\n    }\n};`;
  return Object.freeze({ id, slug, functionName, returnType, parameters, parserId, tree: true,
    className: resultKind === 'codec' ? 'Codec' : 'Solution', resultKind, call, template,
    parser: text => {
      if (parserId === 'codec-tree') return { root: oneTree(text) };
      if (parserId === 'tree' || parserId === 'next-tree') {
        const root = oneTree(text);
        if (id === 159 && !root.length) throw new Error('Maximum path sum requires a nonempty tree');
        return { root };
      }
      if (parserId === 'two-trees') { const [p, q] = twoTrees(text); return { p, q }; }
      if (parserId === 'tree-refs') { const [root, p, q] = treeReferences(text); return { root, p, q }; }
      if (parserId === 'pre-in') { const [preorder, inorder] = traversals(text); return { preorder, inorder }; }
      const [root, value] = treeAndInt(text);
      if (id === 152 && (value < 1 || value > root.filter(item => item !== null).length)) throw new Error('Invalid k');
      return { root, [parameters[1].name]: value };
    },
    comparison: resultKind === 'tree' || resultKind === 'codec' ? 'tree-level'
      : resultKind === 'paths' ? 'tree-paths'
        : resultKind === 'postorder' || resultKind === 'flatten' || resultKind === 'zigzag-flat' || resultKind === 'vector' ? 'vector'
          : resultKind === 'matrix-lines' ? 'matrix-lines'
            : resultKind === 'identity' || resultKind === 'next-levels' ? 'string'
              : resultKind === 'boolean' ? 'boolean' : 'integer',
    executionMode: 'function', templateVersion: 2 });
});
