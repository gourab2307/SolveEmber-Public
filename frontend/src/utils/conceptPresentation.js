// Presentation copy only. API slugs, scores, prerequisites and recommendations remain unchanged.
const copy = {
  'array-basics': ['Arrays and indexes', 'Find an item in an array by its position, starting at zero.'],
  'array-traversal': ['Walking through arrays', 'Visit each item in order without skipping an index.'],
  'sorted-array-properties': ['Using sorted order', 'Use the order of values to narrow down what to inspect.'],
  'in-place-array-mutation': ['Changing an array in place', 'Rearrange values without making another full array.'],
  'prefix-sum-technique': ['Prefix sums', 'Store running totals to answer range-sum questions quickly.'],
  'search-space-reduction': ['Narrowing the search', 'Rule out candidates using what each comparison tells you.'],
  'binary-search-concept': ['Binary search', 'Repeatedly halve a sorted search range.'],
  'binary-search-on-answer': ['Binary search on an answer', 'Test possible answers to find the smallest or largest one that works.'],
  'string-basics': ['Working with strings', 'Read and change characters while accounting for string operations.'],
  'hash-table-frequency': ['Counting with hash maps', 'Store counts or look up values quickly by key.'],
  'two-pointers-technique': ['Two pointers', 'Move two positions through data to compare or rearrange values.'],
  'sliding-window-technique': ['Sliding window', 'Track a changing section of an array or string.'],
  'linked-list-basics': ['Linked list basics', 'Follow node links to read or change a list.'],
  'linked-list-fast-slow': ['Fast and slow pointers', 'Move pointers at different speeds to find list structure.'],
  'linked-list-reversal': ['Reversing a linked list', 'Change node links so the list runs in the opposite direction.'],
  'stack-lifo-basics': ['Stacks', 'Work with the most recently added item first.'],
  'balanced-parentheses': ['Matching brackets', 'Use a stack to check whether opening and closing brackets match.'],
  'monotonic-stack-concept': ['Ordered stacks', 'Keep stack values in order to find nearby larger or smaller values.'],
  'queue-fifo-basics': ['Queues', 'Work with the earliest added item first.'],
  'recursion-fundamentals': ['Recursion', 'Solve a smaller version of a problem and stop at a base case.'],
  'tree-node-representation': ['Tree basics', 'Understand parent, child, and root relationships.'],
  'tree-traversal-dfs': ['Depth-first tree search', 'Follow a branch before returning to explore another.'],
  'tree-traversal-bfs': ['Level-by-level tree search', 'Visit tree nodes one level at a time.'],
  'bst-invariants': ['Binary search trees', 'Use the ordering rule of left and right subtrees.'],
  'graph-adjacency-representation': ['Representing graphs', 'Store which nodes connect to one another.'],
  'graph-traversal-dfs': ['Depth-first graph search', 'Explore a path before backtracking; watch for cycles.'],
  'graph-traversal-bfs': ['Breadth-first graph search', 'Explore neighbors in layers to find short unweighted paths.'],
  'topological-sort-concept': ['Dependency order', 'Arrange tasks so every prerequisite comes first.'],
  'disjoint-set-union': ['Grouping connected items', 'Track which items belong to the same connected group.'],
  'overlapping-subproblems': ['Repeated smaller problems', 'Notice when a problem asks you to solve the same smaller case again.'],
  'memoization-technique': ['Remembering previous results', 'Save results of smaller cases so you compute them once.'],
  'one-dimensional-tabulation': ['One-dimensional dynamic programming', 'Build answers from smaller states in a single list.'],
  'knapsack-state-transitions': ['Choosing items with limits', 'Track the best result as available choices and limits change.'],
  'two-dimensional-dp': ['Two-dimensional dynamic programming', 'Use a grid of states when an answer depends on two positions.'],
  'greedy-choice-property': ['Greedy choices', 'Check when the best immediate choice leads to a valid overall answer.'],
  'interval-sorting-scheduling': ['Intervals and scheduling', 'Sort ranges by their endpoints to reason about overlap.'],
};

export const conceptName = node => copy[node?.slug]?.[0] || node?.name || '';
export const conceptDescription = node => copy[node?.slug]?.[1] || node?.description || '';
export function learningReason(item, hasSubmissions) {
  if (!hasSubmissions) return 'A starting step in this concept’s prerequisite path.';
  if (item.status === 'mastered') return 'Your completed submissions show progress here.';
  if (item.status === 'needs_practice') return 'Your completed submissions suggest more practice here.';
  return 'No completed submission has assessed this concept yet.';
}
