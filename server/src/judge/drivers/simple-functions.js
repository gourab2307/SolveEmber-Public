import { integerVector, scalarInteger, twoStrings, vectorAndInteger, longLong, finiteDouble, strictBoolean, longLongVector, stringVector, integerMatrix, twoIntegerVectors, vectorAndTwoIntegers, twoScalarIntegers, countedIntegerRows, integerTriangle, characterMatrix, integerAndTwoVectors, stringAndWords, charactersAndInteger, countedRowsAndInteger } from '../type-helpers.js';

const specs = [
  [5, 'maximum-subarray', 'maxSubArray', 'int', [['nums', 'vector<int>&']], 'vector'],
  [6, 'longest-substring-without-repeating', 'lengthOfLongestSubstring', 'int', [['s', 'string']], 'string'],
  [7, 'container-with-most-water', 'maxArea', 'int', [['height', 'vector<int>&']], 'vector'],
  [10, 'trapping-rain-water', 'trap', 'int', [['height', 'vector<int>&']], 'vector'],
  [11, 'best-time-to-buy-and-sell-stock', 'maxProfit', 'int', [['prices', 'vector<int>&']], 'vector'],
  [12, 'contains-duplicate', 'containsDuplicate', 'bool', [['nums', 'vector<int>&']], 'vector'],
  [13, 'rotate-array', 'rotate', 'void', [['nums', 'vector<int>&'], ['k', 'int']], 'vector-int'],
  [14, 'product-of-array-except-self', 'productExceptSelf', 'vector<int>', [['nums', 'vector<int>&']], 'vector'],
  [16, 'squares-of-a-sorted-array', 'sortedSquares', 'vector<int>', [['nums', 'vector<int>&']], 'vector'],
  [18, 'subarray-sum-equals-k', 'subarraySum', 'int', [['nums', 'vector<int>&'], ['k', 'int']], 'vector-int'],
  [19, 'find-minimum-in-rotated-sorted-array', 'findMin', 'int', [['nums', 'vector<int>&']], 'vector'],
  [25, 'majority-element', 'majorityElement', 'int', [['nums', 'vector<int>&']], 'vector'],
  [26, 'missing-number', 'missingNumber', 'int', [['nums', 'vector<int>&']], 'vector'],
  [28, 'valid-anagram', 'isAnagram', 'bool', [['s', 'string'], ['t', 'string']], 'two-strings'],
  [47, 'search-insert-position', 'searchInsert', 'int', [['nums', 'vector<int>&'], ['target', 'int']], 'vector-int'],
  [51, 'single-element-in-a-sorted-array', 'singleNonDuplicate', 'int', [['nums', 'vector<int>&']], 'vector'],
  [55, 'sqrt-x', 'mySqrt', 'int', [['x', 'int']], 'int'],
  [60, 'valid-perfect-square', 'isPerfectSquare', 'bool', [['num', 'int']], 'int'],
  [83, 'climbing-stairs', 'climbStairs', 'int', [['n', 'int']], 'int'],
];

const parse = (kind, parameters, text) => {
  const values = kind === 'vector' ? [integerVector(text)] : kind === 'vector-int' ? vectorAndInteger(text)
    : kind === 'int' ? [scalarInteger(text)] : kind === 'long-long' ? [longLong(text)]
      : kind === 'double' ? [finiteDouble(text)] : kind === 'bool' ? [strictBoolean(text)]
        : kind === 'long-vector' ? [longLongVector(text)] : kind === 'string-vector' ? [stringVector(text)]
          : kind === 'matrix' ? [integerMatrix(text)] : kind === 'counted-pairs' ? [countedIntegerRows(text)]
            : kind === 'triangle' ? [integerTriangle(text)] : kind === 'char-matrix' ? [characterMatrix(text)]
              : kind === 'two-vectors' ? twoIntegerVectors(text) : kind === 'vector-int-int' ? vectorAndTwoIntegers(text)
                : kind === 'int-int' ? twoScalarIntegers(text) : kind === 'vector-int-reversed' ? vectorAndInteger(text).reverse()
                  : kind === 'int-two-vectors' ? integerAndTwoVectors(text) : kind === 'string-words' ? stringAndWords(text)
                    : kind === 'char-vector-int' ? charactersAndInteger(text) : kind === 'counted-pairs-int' ? countedRowsAndInteger(text)
                  : kind === 'two-strings' ? twoStrings(text)
            : [text.replace(/\r?\n$/, '')];
  return Object.fromEntries(parameters.map((parameter, index) => [parameter.name, values[index]]));
};

export function createSimpleDriver([id, slug, functionName, returnType, args, parserId]) {
  const parameters = args.map(([name, type]) => ({ name, type }));
  const names = parameters.map(parameter => parameter.name).join(', ');
  const signature = parameters.map(parameter => `${parameter.type} ${parameter.name}`).join(', ');
  const statement = returnType === 'void' ? `solution.${functionName}(${names}); ${parameters[0].type.includes('vector<vector<') ? 'printMatrix' : 'printVector'}(${parameters[0].name});`
    : ['vector<vector<int>>', 'vector<vector<string>>'].includes(returnType) ? `auto answer = solution.${functionName}(${names}); printMatrix(answer);`
      : ['vector<int>', 'vector<long long>', 'vector<string>'].includes(returnType) ? `auto answer = solution.${functionName}(${names}); printVector(answer);`
      : returnType === 'bool' ? `bool answer = solution.${functionName}(${names}); cout << (answer ? "true" : "false");`
        : returnType === 'double' ? `auto answer = solution.${functionName}(${names}); cout << setprecision(17) << answer;`
          : `auto answer = solution.${functionName}(${names}); cout << answer;`;
  return Object.freeze({ id, slug, functionName, returnType, parameters, parserId, simple: true,
    parser: text => parse(parserId, parameters, text),
    comparison: returnType === 'void' ? (parameters[0].type.includes('vector<vector<char>>') ? 'char-matrix-lines' : parameters[0].type.includes('vector<vector<') ? 'matrix-lines' : 'vector') : returnType === 'vector<int>' ? 'vector' : returnType === 'vector<long long>' ? 'long-long-vector'
      : returnType === 'vector<string>' ? 'string-vector' : returnType === 'vector<vector<int>>' ? 'matrix-lines' : returnType === 'vector<vector<string>>' ? 'string-matrix-lines'
        : returnType === 'bool' ? 'boolean' : returnType === 'long long' ? 'long-long' : returnType === 'double' ? 'double' : returnType === 'string' ? 'string' : 'integer',
    call: statement, template: `class Solution {\npublic:\n    ${returnType} ${functionName}(${signature}) {\n\n    }\n};`,
    executionMode: 'function', templateVersion: 2 });
}

export const simpleFunctionDrivers = specs.map(createSimpleDriver);
