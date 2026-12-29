import { integers, scalarInteger } from '../type-helpers.js';

const int32 = value => {
  if (value < -2147483648 || value > 2147483647) throw new Error('Integer outside C++ int range');
  return value;
};
const number = text => int32(scalarInteger(text));
const row = (text, width) => {
  const values = integers(text).map(int32);
  if (values.length !== width) throw new Error('Invalid graph row width');
  return values;
};
const split = text => text.replace(/\r\n/g, '\n').split('\n');
const counted = (text, width, firstIsCount = false) => {
  const parts = split(text), header = row(parts.shift() ?? '', 1);
  const edgeCount = firstIsCount ? header[0] : number(parts.shift() ?? '');
  if (edgeCount < 0 || edgeCount > 10000) throw new Error('Invalid edge count');
  if (parts.length === edgeCount + 1 && parts.at(-1) === '') parts.pop();
  if (parts.length !== edgeCount) throw new Error('Incomplete edge list');
  return [header, parts.map(item => row(item, width))];
};
const checkEndpoints = (edges, n, first = 0, oneBased = false) => {
  const low = oneBased ? 1 : 0, high = oneBased ? n : n - 1;
  if (edges.some(edge => edge[first] < low || edge[first] > high || edge[first + 1] < low || edge[first + 1] > high))
    throw new Error('Graph endpoint outside vertex range');
};
const adjacency = (text, { oneBased = false, undirected = false, dag = false, connected = false } = {}) => {
  const parts = split(text), n = number(parts.shift() ?? '');
  if (n < 0 || n > 10000 || parts.length !== n) throw new Error('Invalid adjacency row count');
  const graph = parts.map(item => integers(item).map(int32));
  if (graph.reduce((sum, neighbors) => sum + neighbors.length, 0) > 10000) throw new Error('Graph has too many edges');
  graph.forEach((neighbors, index) => neighbors.forEach(value => {
    if (value < (oneBased ? 1 : 0) || value >= (oneBased ? n + 1 : n)) throw new Error(`Invalid neighbor at ${index}`);
  }));
  if (undirected) {
    const counts = new Map();
    graph.forEach((neighbors, index) => neighbors.forEach(value => {
      const key = `${oneBased ? index + 1 : index},${value}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }));
    for (const [key, count] of counts) {
      const [a, b] = key.split(',');
      if (counts.get(`${b},${a}`) !== count) throw new Error('Asymmetric undirected adjacency');
    }
  }
  if (connected && n) {
    const seen = new Set([0]), pending = [0];
    while (pending.length) for (const value of graph[pending.pop()]) {
      const next = oneBased ? value - 1 : value;
      if (!seen.has(next)) { seen.add(next); pending.push(next); }
    }
    if (seen.size !== n) throw new Error('Graph must be connected');
  }
  if (dag) {
    const color = Array(n).fill(0);
    const visit = node => {
      if (color[node] === 1) throw new Error('Expected a DAG');
      if (color[node] === 2) return;
      color[node] = 1;
      for (const next of graph[node]) visit(next);
      color[node] = 2;
    };
    for (let node = 0; node < n; node++) visit(node);
  }
  return graph;
};
const grid = text => {
  const parts = split(text), [m, n] = row(parts.shift() ?? '', 2);
  if (m < 0 || n < 0 || m * n > 10000 || parts.length !== m) throw new Error('Invalid grid dimensions');
  const heights = parts.map(item => row(item, n));
  if (heights.some(values => values.some(value => value < 0))) throw new Error('Invalid height');
  return heights;
};
const words = text => {
  const parts = split(text);
  if (parts.length !== 3) throw new Error('Expected two words and a dictionary');
  const [beginWord, endWord] = parts, wordList = parts[2].trim() ? parts[2].trim().split(/\s+/) : [];
  if (!beginWord || beginWord.length !== endWord.length || wordList.some(word => word.length !== beginWord.length)) throw new Error('Invalid word length');
  return { beginWord, endWord, wordList };
};
const tickets = text => {
  const parts = split(text), count = number(parts.shift() ?? '');
  if (count < 0 || count > 10000) throw new Error('Invalid ticket count');
  if (parts.length === count + 1 && parts.at(-1) === '') parts.pop();
  if (parts.length !== count) throw new Error('Incomplete ticket list');
  return parts.map(item => {
    const pair = item.trim().split(/\s+/);
    if (pair.length !== 2 || pair.some(value => !/^[A-Z]{3}$/.test(value))) throw new Error('Invalid airport pair');
    return pair;
  });
};

const graphComment = `/**
 * Definition for an undirected graph node.
 * struct GraphNode {
 *     int val;
 *     vector<GraphNode*> neighbors;
 *     GraphNode() : val(0) {}
 *     GraphNode(int x) : val(x) {}
 * };
 */`;
const specs = [
  [162, 'clone-graph', 'cloneGraph', 'GraphNode*', [['node', 'GraphNode*']], 'clone-adjacency', 'clone-count'],
  [164, 'pacific-atlantic-water-flow', 'pacificAtlantic', 'int', [['heights', 'vector<vector<int>>&']], 'grid', 'integer'],
  [167, 'course-schedule', 'canFinish', 'bool', [['numCourses', 'int'], ['prerequisites', 'vector<vector<int>>&']], 'courses', 'boolean'],
  [168, 'course-schedule-ii', 'findOrder', 'vector<int>', [['numCourses', 'int'], ['prerequisites', 'vector<vector<int>>&']], 'courses', 'topological-order'],
  [169, 'redundant-connection', 'findRedundantConnection', 'vector<int>', [['edges', 'vector<vector<int>>&']], 'one-based-edges', 'vector'],
  [170, 'number-of-connected-components', 'countComponents', 'int', [['n', 'int'], ['edges', 'vector<vector<int>>&']], 'n-edges', 'integer'],
  [171, 'graph-valid-tree', 'validTree', 'bool', [['n', 'int'], ['edges', 'vector<vector<int>>&']], 'n-edges', 'boolean'],
  [172, 'word-ladder', 'ladderLength', 'int', [['beginWord', 'string'], ['endWord', 'string'], ['wordList', 'vector<string>&']], 'words', 'integer'],
  [173, 'network-delay-time', 'networkDelayTime', 'int', [['times', 'vector<vector<int>>&'], ['n', 'int'], ['k', 'int']], 'network', 'integer'],
  [174, 'cheapest-flights-within-k-stops', 'findCheapestPrice', 'int', [['n', 'int'], ['flights', 'vector<vector<int>>&'], ['src', 'int'], ['dst', 'int'], ['k', 'int']], 'flights', 'integer'],
  [175, 'is-graph-bipartite', 'isBipartite', 'bool', [['graph', 'vector<vector<int>>&']], 'undirected-adjacency', 'boolean'],
  [176, 'find-eventual-safe-states', 'eventualSafeNodes', 'vector<int>', [['graph', 'vector<vector<int>>&']], 'directed-adjacency', 'vector'],
  [177, 'all-paths-from-source-to-target', 'allPathsSourceTarget', 'vector<vector<int>>', [['graph', 'vector<vector<int>>&']], 'dag-adjacency', 'graph-paths'],
  [178, 'reorder-routes', 'minReorder', 'int', [['n', 'int'], ['connections', 'vector<vector<int>>&']], 'routes', 'integer'],
  [179, 'critical-connections-in-a-network', 'criticalConnections', 'int', [['n', 'int'], ['connections', 'vector<vector<int>>&']], 'n-edges', 'integer'],
  [180, 'reconstruct-itinerary', 'findItinerary', 'vector<string>', [['tickets', 'vector<vector<string>>&']], 'tickets', 'string-vector'],
];

function parse(kind, text) {
  if (kind === 'clone-adjacency') return { node: adjacency(text, { oneBased: true, undirected: true, connected: true }) };
  if (kind === 'grid') return { heights: grid(text) };
  if (kind === 'courses' || kind === 'n-edges') {
    const [[n], edges] = counted(text, 2);
    if (n < 0 || n > 10000) throw new Error('Invalid vertex count');
    checkEndpoints(edges, n);
    return kind === 'courses' ? { numCourses: n, prerequisites: edges } : { n, edges, connections: edges };
  }
  if (kind === 'one-based-edges') {
    const [[count], edges] = counted(text, 2, true);
    checkEndpoints(edges, count, 0, true);
    return { edges };
  }
  if (kind === 'words') return words(text);
  if (kind === 'network') {
    const parts = split(text), [n, k] = row(parts.shift() ?? '', 2);
    const count = number(parts.shift() ?? '');
    if (n < 1 || n > 10000 || k < 1 || k > n || count < 0 || count > 10000) throw new Error('Invalid network header');
    if (parts.length === count + 1 && parts.at(-1) === '') parts.pop();
    if (parts.length !== count) throw new Error('Incomplete weighted edges');
    const times = parts.map(item => row(item, 3));
    checkEndpoints(times, n, 0, true);
    if (times.some(edge => edge[2] < 0)) throw new Error('Negative travel time');
    return { times, n, k };
  }
  if (kind === 'flights') {
    const parts = split(text), [n, src, dst, k] = row(parts.shift() ?? '', 4);
    const count = number(parts.shift() ?? '');
    if (n < 1 || n > 10000 || src < 0 || src >= n || dst < 0 || dst >= n || k < 0 || count < 0 || count > 10000) throw new Error('Invalid flight header');
    if (parts.length === count + 1 && parts.at(-1) === '') parts.pop();
    if (parts.length !== count) throw new Error('Incomplete flights');
    const flights = parts.map(item => row(item, 3));
    checkEndpoints(flights, n);
    if (flights.some(edge => edge[2] < 0)) throw new Error('Negative flight cost');
    return { n, flights, src, dst, k };
  }
  if (kind === 'undirected-adjacency') return { graph: adjacency(text, { undirected: true }) };
  if (kind === 'directed-adjacency') return { graph: adjacency(text) };
  if (kind === 'dag-adjacency') return { graph: adjacency(text, { dag: true }) };
  if (kind === 'routes') {
    const parts = split(text), n = number(parts.shift() ?? '');
    if (n < 1 || n > 10000 || parts.length !== n - 1) throw new Error('Invalid route count');
    const connections = parts.map(item => row(item, 2));
    checkEndpoints(connections, n);
    const graph = Array.from({ length: n }, () => []);
    for (const [a, b] of connections) { if (a === b) throw new Error('Self route'); graph[a].push(b); graph[b].push(a); }
    const seen = new Set([0]), pending = [0];
    while (pending.length) for (const next of graph[pending.pop()]) if (!seen.has(next)) { seen.add(next); pending.push(next); }
    if (seen.size !== n) throw new Error('Routes must form a tree');
    return { n, connections };
  }
  return { tickets: tickets(text) };
}

export const graphDrivers = specs.map(([id, slug, functionName, returnType, args, parserId, resultKind]) => {
  const parameters = args.map(([name, type]) => ({ name, type }));
  const names = parameters.map(item => item.name).join(', ');
  const signature = parameters.map(item => `${item.type} ${item.name}`).join(', ');
  const call = resultKind === 'clone-count' ? `GraphNode* answer = solution.${functionName}(${names}); emitClone(answer, adjacency, originals);`
    : resultKind === 'boolean' ? `cout << boolalpha << solution.${functionName}(${names});`
      : resultKind === 'graph-paths' ? `auto answer = solution.${functionName}(${names}); printMatrix(answer);`
        : resultKind === 'topological-order' || resultKind === 'vector' || resultKind === 'string-vector' ? `auto answer = solution.${functionName}(${names}); printVector(answer);`
          : `cout << solution.${functionName}(${names});`;
  return Object.freeze({ id, slug, functionName, returnType, parameters, parserId, graph: true, resultKind,
    parser: text => {
      const values = parse(parserId, text);
      return Object.fromEntries(parameters.map(parameter => [parameter.name, values[parameter.name]]));
    },
    comparison: resultKind === 'topological-order' ? 'topological-order' : resultKind === 'graph-paths' ? 'graph-paths'
      : resultKind === 'clone-count' || resultKind === 'integer' ? 'integer' : resultKind,
    call, template: `${resultKind === 'clone-count' ? graphComment + '\n\n' : ''}class Solution {\npublic:\n    ${returnType} ${functionName}(${signature}) {\n\n    }\n};`,
    executionMode: 'function', templateVersion: 2 });
});
