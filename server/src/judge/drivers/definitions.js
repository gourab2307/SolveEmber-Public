import { integers, matrixTarget, vectorTarget, serializeBoolean, serializeInteger, serializeVector } from '../type-helpers.js';
import { simpleFunctionDrivers } from './simple-functions.js';
import { phaseThreeDrivers } from './phase-three-functions.js';
import { phaseFourDrivers } from './phase-four-functions.js';
import { linkedListDrivers } from './linked-list-functions.js';
import { treeDrivers } from './tree-functions.js';
import { graphDrivers } from './graph-functions.js';
import { statefulDrivers } from './stateful-classes.js';
import { correctedDrivers } from './corrected-functions.js';
import { oracleDrivers } from './oracle-functions.js';
const definitions = [
  { id: 1, slug: 'two-sum', functionName: 'twoSum', parameters: [{ name: 'nums', type: 'vector<int>&' }, { name: 'target', type: 'int' }], returnType: 'vector<int>', parser: vectorTarget, parserId: 'vector-target', serializer: serializeVector, comparison: 'two-sum', call: 'auto answer = solution.twoSum(nums, target); printVector(answer);', template: 'class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n\n    }\n};' },
  { id: 2, slug: 'valid-palindrome', functionName: 'isPalindrome', parameters: [{ name: 's', type: 'string' }], returnType: 'bool', parser: text => ({ s: text.replace(/\r?\n$/, '') }), parserId: 'raw-string', serializer: serializeBoolean, comparison: 'boolean', call: 'bool answer = solution.isPalindrome(s); cout << (answer ? "true" : "false");', template: 'class Solution {\npublic:\n    bool isPalindrome(string s) {\n\n    }\n};' },
  { id: 3, slug: 'binary-search', functionName: 'search', parameters: [{ name: 'nums', type: 'vector<int>&' }, { name: 'target', type: 'int' }], returnType: 'int', parser: vectorTarget, parserId: 'vector-target', serializer: serializeInteger, comparison: 'integer', call: 'int answer = solution.search(nums, target); cout << answer;', template: 'class Solution {\npublic:\n    int search(vector<int>& nums, int target) {\n\n    }\n};' },
  { id: 15, slug: 'move-zeroes', functionName: 'moveZeroes', parameters: [{ name: 'nums', type: 'vector<int>&' }], returnType: 'void', parser: text => ({ nums: integers(text) }), parserId: 'vector', serializer: serializeVector, comparison: 'vector', call: 'solution.moveZeroes(nums); printVector(nums);', template: 'class Solution {\npublic:\n    void moveZeroes(vector<int>& nums) {\n\n    }\n};' },
  { id: 50, slug: 'search-a-2d-matrix', functionName: 'searchMatrix', parameters: [{ name: 'matrix', type: 'vector<vector<int>>&' }, { name: 'target', type: 'int' }], returnType: 'bool', parser: matrixTarget, parserId: 'matrix-target', serializer: serializeBoolean, comparison: 'boolean', call: 'bool answer = solution.searchMatrix(matrix, target); cout << (answer ? "true" : "false");', template: 'class Solution {\npublic:\n    bool searchMatrix(vector<vector<int>>& matrix,\n                      int target) {\n\n    }\n};' },
];
export const drivers = new Map([...definitions.map(item => [item.id, Object.freeze({ ...item, executionMode: 'function', templateVersion: 2 })]), ...simpleFunctionDrivers.map(item => [item.id, item]), ...phaseThreeDrivers.map(item => [item.id, item]), ...phaseFourDrivers.map(item => [item.id, item]), ...linkedListDrivers.map(item => [item.id, item]), ...treeDrivers.map(item => [item.id, item]), ...graphDrivers.map(item => [item.id, item]), ...statefulDrivers.map(item => [item.id, item]), ...correctedDrivers.map(item => [item.id, item]), ...oracleDrivers.map(item => [item.id, item])]);
