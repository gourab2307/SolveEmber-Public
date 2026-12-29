// Hidden graph support. Input is validated in JavaScript before remote execution.
export const graphCpp = `struct GraphNode {
    int val; vector<GraphNode*> neighbors;
    GraphNode() : val(0) {}
    GraphNode(int x) : val(x) {}
    GraphNode(int x, vector<GraphNode*> neighbors) : val(x), neighbors(neighbors) {}
};
vector<vector<int>> readGraphRows(int count, int width) {
    vector<vector<int>> rows(count, vector<int>(width));
    for (auto& row : rows) for (int& value : row) cin >> value;
    return rows;
}
vector<vector<int>> readAdjacencyRows(int count) {
    vector<vector<int>> rows; string line;
    for (int i = 0; i < count; ++i) {
        getline(cin, line); istringstream stream(line); vector<int> row; int value;
        while (stream >> value) row.push_back(value);
        rows.push_back(row);
    }
    return rows;
}
GraphNode* buildGraph(const vector<vector<int>>& adjacency, vector<GraphNode*>& originals) {
    for (size_t i = 0; i < adjacency.size(); ++i) originals.push_back(new GraphNode(int(i) + 1));
    for (size_t i = 0; i < adjacency.size(); ++i)
        for (int neighbor : adjacency[i]) originals[i]->neighbors.push_back(originals.at(neighbor - 1));
    return originals.empty() ? nullptr : originals[0];
}
void emitClone(GraphNode* copy, const vector<vector<int>>& adjacency, const vector<GraphNode*>& originals) {
    if (adjacency.empty()) { cout << (copy ? "__INVALID_GRAPH__" : "0"); return; }
    if (!copy || copy->val != 1) { cout << "__INVALID_GRAPH__"; return; }
    unordered_set<GraphNode*> source(originals.begin(), originals.end()), seen;
    unordered_map<int, GraphNode*> labels; queue<GraphNode*> pending; pending.push(copy);
    while (!pending.empty()) {
        GraphNode* node = pending.front(); pending.pop();
        if (seen.count(node)) continue;
        if (seen.size() >= 10000 || source.count(node) || node->val < 1 || node->val > int(adjacency.size()) ||
            (labels.count(node->val) && labels[node->val] != node)) { cout << "__INVALID_GRAPH__"; return; }
        seen.insert(node); labels[node->val] = node;
        vector<int> actual;
        if (node->neighbors.size() > 10000) { cout << "__INVALID_GRAPH__"; return; }
        for (GraphNode* neighbor : node->neighbors) {
            if (!neighbor) { cout << "__INVALID_GRAPH__"; return; }
            actual.push_back(neighbor->val); pending.push(neighbor);
        }
        vector<int> expected = adjacency[node->val - 1];
        sort(actual.begin(), actual.end()); sort(expected.begin(), expected.end());
        if (actual != expected) { cout << "__INVALID_GRAPH__"; return; }
    }
    if (seen.size() != adjacency.size()) cout << "__INVALID_GRAPH__";
    else cout << seen.size();
}
`;

export function graphReader(driver) {
  const kind = driver.parserId;
  if (kind === 'clone-adjacency') return `int count; if (!(cin >> count) || count < 0 || count > 10000) return 1; string rest; getline(cin, rest); auto adjacency = readAdjacencyRows(count); vector<GraphNode*> originals; GraphNode* node = buildGraph(adjacency, originals);`;
  if (kind === 'grid') return `int rows, columns; if (!(cin >> rows >> columns) || rows < 0 || columns < 0 || rows * columns > 10000) return 1; auto heights = readGraphRows(rows, columns);`;
  if (kind === 'courses') return `int numCourses, count; if (!(cin >> numCourses >> count) || numCourses < 0 || count < 0 || count > 10000) return 1; auto prerequisites = readGraphRows(count, 2);`;
  if (kind === 'one-based-edges') return `int count; if (!(cin >> count) || count < 0 || count > 10000) return 1; auto edges = readGraphRows(count, 2);`;
  if (kind === 'n-edges') return `int n, count; if (!(cin >> n >> count) || n < 0 || count < 0 || count > 10000) return 1; auto ${driver.parameters[1].name} = readGraphRows(count, 2);`;
  if (kind === 'words') return `string beginWord, endWord, row, word; getline(cin, beginWord); getline(cin, endWord); getline(cin, row); istringstream words(row); vector<string> wordList; while (words >> word) wordList.push_back(word);`;
  if (kind === 'network') return `int n, k, count; if (!(cin >> n >> k >> count) || n < 1 || count < 0 || count > 10000) return 1; auto times = readGraphRows(count, 3);`;
  if (kind === 'flights') return `int n, src, dst, k, count; if (!(cin >> n >> src >> dst >> k >> count) || n < 1 || count < 0 || count > 10000) return 1; auto flights = readGraphRows(count, 3);`;
  if (kind === 'undirected-adjacency' || kind === 'directed-adjacency' || kind === 'dag-adjacency') return `int count; if (!(cin >> count) || count < 0 || count > 10000) return 1; string rest; getline(cin, rest); auto graph = readAdjacencyRows(count);`;
  if (kind === 'routes') return `int n; if (!(cin >> n) || n < 1 || n > 10000) return 1; auto connections = readGraphRows(n - 1, 2);`;
  if (kind === 'tickets') return `int count; if (!(cin >> count) || count < 0 || count > 10000) return 1; vector<vector<string>> tickets(count, vector<string>(2)); for (auto& pair : tickets) if (!(cin >> pair[0] >> pair[1])) return 1;`;
  throw new Error('Unknown graph parser');
}
