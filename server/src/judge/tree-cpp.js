// Hidden tree support. User code runs in a separate remote process, so nodes are
// not explicitly freed after user methods that may replace or delete them.
export const treeCpp = `struct TreeNode {
    int val; TreeNode* left; TreeNode* right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode* left, TreeNode* right) : val(x), left(left), right(right) {}
};
struct NextNode {
    int val; NextNode* left; NextNode* right; NextNode* next;
    NextNode() : val(0), left(nullptr), right(nullptr), next(nullptr) {}
    NextNode(int x) : val(x), left(nullptr), right(nullptr), next(nullptr) {}
    NextNode(int x, NextNode* left, NextNode* right, NextNode* next)
      : val(x), left(left), right(right), next(next) {}
};
vector<string> readTreeTokens() {
    string line, token; getline(cin, line); istringstream stream(line); vector<string> tokens;
    while (stream >> token) tokens.push_back(token);
    return tokens;
}
vector<int> readTreeIntegers() {
    string line; getline(cin, line); istringstream stream(line); vector<int> values; int value;
    while (stream >> value) values.push_back(value);
    return values;
}
template<class Node> Node* buildTree(const vector<string>& tokens, vector<Node*>& nodes) {
    if (tokens.empty() || tokens[0] == "null") return nullptr;
    auto* root = new Node(stoi(tokens[0])); nodes.push_back(root); queue<Node*> pending; pending.push(root);
    size_t index = 1;
    while (!pending.empty() && index < tokens.size()) {
        Node* parent = pending.front(); pending.pop();
        if (tokens[index] != "null") { parent->left = new Node(stoi(tokens[index])); nodes.push_back(parent->left); pending.push(parent->left); }
        ++index;
        if (index < tokens.size()) {
            if (tokens[index] != "null") { parent->right = new Node(stoi(tokens[index])); nodes.push_back(parent->right); pending.push(parent->right); }
            ++index;
        }
    }
    return root;
}
template<class Node> vector<string> treeTokens(Node* root) {
    if (!root) return {};
    vector<string> tokens; queue<Node*> pending; unordered_set<Node*> seen; pending.push(root);
    while (!pending.empty()) {
        Node* node = pending.front(); pending.pop();
        if (!node) { tokens.push_back("null"); continue; }
        if (seen.size() >= 10000 || !seen.insert(node).second) return {"__INVALID_TREE__"};
        tokens.push_back(to_string(node->val)); pending.push(node->left); pending.push(node->right);
    }
    while (!tokens.empty() && tokens.back() == "null") tokens.pop_back();
    return tokens;
}
void emitTokens(const vector<string>& tokens) {
    for (size_t i = 0; i < tokens.size(); ++i) { if (i) cout << ' '; cout << tokens[i]; }
}
void emitTree(TreeNode* root) { emitTokens(treeTokens(root)); }
TreeNode* findTreeNode(const vector<TreeNode*>& nodes, int value) {
    for (auto* node : nodes) if (node->val == value) return node;
    return nullptr;
}
TreeNode* treeLca(TreeNode* root, TreeNode* p, TreeNode* q) {
    if (!root || root == p || root == q) return root;
    TreeNode* left = treeLca(root->left, p, q), *right = treeLca(root->right, p, q);
    return left && right ? root : left ? left : right;
}
bool traversalsOf(TreeNode* node, vector<int>& pre, vector<int>& in, vector<int>& post,
                  unordered_set<TreeNode*>& seen) {
    if (!node) return true;
    if (seen.size() >= 10000 || !seen.insert(node).second) return false;
    pre.push_back(node->val);
    if (!traversalsOf(node->left, pre, in, post, seen)) return false;
    in.push_back(node->val);
    if (!traversalsOf(node->right, pre, in, post, seen)) return false;
    post.push_back(node->val); return true;
}
void emitPostorder(TreeNode* root, const vector<int>& preorder, const vector<int>& inorder) {
    vector<int> pre, in, post; unordered_set<TreeNode*> seen;
    if (!traversalsOf(root, pre, in, post, seen) || pre != preorder || in != inorder) cout << "__INVALID_TREE__";
    else printVector(post);
}
void emitFlattened(TreeNode* root, const unordered_map<TreeNode*, int>& original) {
    vector<int> values; unordered_set<TreeNode*> seen;
    for (TreeNode* node = root; node; node = node->right) {
        auto it = original.find(node);
        if (seen.size() >= 10000 || !seen.insert(node).second || it == original.end() ||
            node->val != it->second || node->left) { cout << "__INVALID_TREE__"; return; }
        values.push_back(node->val);
    }
    if (seen.size() != original.size()) cout << "__INVALID_TREE__";
    else printVector(values);
}
vector<vector<NextNode*>> nextLevels(NextNode* root) {
    vector<vector<NextNode*>> levels; if (!root) return levels;
    queue<NextNode*> pending; pending.push(root);
    while (!pending.empty() && levels.size() < 10000) {
        int count = pending.size(); vector<NextNode*> level;
        while (count--) { NextNode* node = pending.front(); pending.pop(); level.push_back(node);
            if (node->left) pending.push(node->left); if (node->right) pending.push(node->right); }
        levels.push_back(level);
    }
    return levels;
}
using NextTopology = unordered_map<NextNode*, tuple<int, NextNode*, NextNode*>>;
NextTopology nextSnapshot(const vector<NextNode*>& nodes) {
    NextTopology state; for (auto* node : nodes) state[node] = {node->val, node->left, node->right}; return state;
}
void emitNextLevels(NextNode* answer, NextNode* root, const vector<vector<NextNode*>>& levels,
                    const NextTopology& original) {
    if (answer != root) { cout << "__INVALID_NEXT__"; return; }
    vector<string> output;
    for (const auto& level : levels) {
        for (size_t i = 0; i < level.size(); ++i) {
            NextNode* node = level[i]; auto it = original.find(node);
            if (it == original.end() || node->val != get<0>(it->second) ||
                node->left != get<1>(it->second) || node->right != get<2>(it->second) ||
                node->next != (i + 1 < level.size() ? level[i + 1] : nullptr)) {
                cout << "__INVALID_NEXT__"; return;
            }
            output.push_back(to_string(node->val));
        }
        output.push_back("#");
    }
    emitTokens(output);
}
bool collectPointers(TreeNode* root, unordered_set<TreeNode*>& seen) {
    if (!root) return true;
    vector<TreeNode*> pending{root};
    while (!pending.empty()) {
        TreeNode* node = pending.back(); pending.pop_back();
        if (seen.size() >= 10000 || !seen.insert(node).second) return false;
        if (node->left) pending.push_back(node->left);
        if (node->right) pending.push_back(node->right);
    }
    return true;
}
void emitCodecRoundtrip(TreeNode* original, TreeNode* answer, const vector<string>& before) {
    auto after = treeTokens(original), decoded = treeTokens(answer);
    unordered_set<TreeNode*> source, copy;
    if (before == vector<string>{"__INVALID_TREE__"} || after != before || decoded != before ||
        !collectPointers(original, source) || !collectPointers(answer, copy)) {
        cout << "__INVALID_TREE__"; return;
    }
    for (auto* node : copy) if (source.count(node)) { cout << "__INVALID_TREE__"; return; }
    emitTokens(decoded);
}
`;

export function treeReader(driver) {
  if (driver.parserId === 'pre-in') return `vector<int> preorder = readTreeIntegers(), inorder = readTreeIntegers();`;
  if (driver.parserId === 'two-trees') return `auto a = readTreeTokens(), b = readTreeTokens(); vector<TreeNode*> firstNodes, secondNodes; TreeNode* p = buildTree(a, firstNodes); TreeNode* q = buildTree(b, secondNodes);`;
  if (driver.parserId === 'next-tree') return `auto tokens = readTreeTokens(); vector<NextNode*> nodes; NextNode* root = buildTree(tokens, nodes); auto levels = nextLevels(root); auto topology = nextSnapshot(nodes);`;
  const base = `auto tokens = readTreeTokens(); vector<TreeNode*> nodes; TreeNode* root = buildTree(tokens, nodes);`;
  if (driver.parserId === 'tree-refs') return `${base} int pValue, qValue; if (!(cin >> pValue >> qValue)) return 1; TreeNode* p = findTreeNode(nodes, pValue); TreeNode* q = findTreeNode(nodes, qValue); if (!p || !q) return 1; TreeNode* expectedLca = treeLca(root, p, q);`;
  if (driver.parserId === 'tree-int') return `${base} int ${driver.parameters[1].name}; if (!(cin >> ${driver.parameters[1].name})) return 1;`;
  if (driver.resultKind === 'flatten') return `${base} unordered_map<TreeNode*, int> original; for (auto* node : nodes) original[node] = node->val;`;
  return base;
}
