// Hidden driver support. Each execution is a separate sandboxed provider process;
// input nodes are intentionally not freed because user methods may delete or share them.
export const linkedListCpp = `struct ListNode {
    int val;
    ListNode* next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode* next) : val(x), next(next) {}
};
vector<int> readListValues() {
    string row; getline(cin, row); istringstream stream(row); vector<int> values;
    int value; while (stream >> value) values.push_back(value);
    return values;
}
ListNode* buildList(const vector<int>& values, vector<ListNode*>& nodes) {
    ListNode* head = nullptr; ListNode** tail = &head;
    for (int value : values) { auto* node = new ListNode(value); nodes.push_back(node); *tail = node; tail = &node->next; }
    return head;
}
unordered_map<ListNode*, int> snapshot(const vector<ListNode*>& nodes) {
    unordered_map<ListNode*, int> original;
    for (auto* node : nodes) original[node] = node->val;
    return original;
}
bool gather(ListNode* head, vector<int>& values, const unordered_map<ListNode*, int>* original = nullptr,
            ListNode* changed = nullptr, int changedValue = 0) {
    unordered_set<ListNode*> seen;
    for (ListNode* node = head; node; node = node->next) {
        if (seen.size() >= 10000 || !seen.insert(node).second) return false;
        if (original) {
            auto it = original->find(node);
            if (it == original->end() || node->val != (node == changed ? changedValue : it->second)) return false;
        }
        values.push_back(node->val);
    }
    return true;
}
void emitValues(const vector<int>& values) {
    for (size_t i = 0; i < values.size(); ++i) { if (i) cout << ' '; cout << values[i]; }
}
void emitList(ListNode* head) {
    vector<int> values; if (gather(head, values)) emitValues(values); else cout << "__INVALID_LIST__";
}
void emitSubset(ListNode* head, const unordered_map<ListNode*, int>& original) {
    vector<int> values; if (gather(head, values, &original)) emitValues(values); else cout << "__INVALID_LIST__";
}
void emitPermutation(ListNode* head, const unordered_map<ListNode*, int>& original) {
    vector<int> values;
    if (!gather(head, values, &original) || values.size() != original.size()) cout << "__INVALID_LIST__";
    else emitValues(values);
}
void emitDeleted(ListNode* head, ListNode* target, const unordered_map<ListNode*, int>& original, int successorValue) {
    vector<int> values;
    if (!gather(head, values, &original, target, successorValue) || values.size() + 1 != original.size()) {
        cout << "__INVALID_LIST__"; return;
    }
    bool found = false; unordered_set<ListNode*> seen;
    for (ListNode* node = head; node && seen.insert(node).second; node = node->next) if (node == target) found = true;
    if (found) emitValues(values); else cout << "__INVALID_LIST__";
}
`;

export function linkedListReader(driver) {
  const names = driver.parameters.map(parameter => parameter.name);
  if (driver.parserId === 'list' || driver.parserId === 'list-int' || driver.parserId === 'delete-node') {
    const first = driver.parserId === 'delete-node' ? 'head' : names[0];
    const base = `vector<int> values = readListValues(); vector<ListNode*> nodes; ListNode* ${first} = buildList(values, nodes); auto original = snapshot(nodes);`;
    if (driver.parserId === 'list') return base;
    if (driver.parserId === 'list-int') return `${base} int ${names[1]}; if (!(cin >> ${names[1]})) return 1;`;
    return `${base} int targetValue; if (!(cin >> targetValue)) return 1; ListNode* node = nullptr; for (auto* candidate : nodes) if (candidate->val == targetValue) node = candidate; if (!node || !node->next) return 1; int successorValue = node->next->val;`;
  }
  if (driver.parserId === 'two-lists') return `auto firstValues = readListValues(), secondValues = readListValues(); vector<ListNode*> nodes; ListNode* ${names[0]} = buildList(firstValues, nodes); ListNode* ${names[1]} = buildList(secondValues, nodes); auto original = snapshot(nodes);`;
  if (driver.parserId === 'cycle') return `vector<int> values = readListValues(); int pos; if (!(cin >> pos)) return 1; vector<ListNode*> nodes; ListNode* head = buildList(values, nodes); ListNode* entry = pos < 0 ? nullptr : nodes.at(pos); if (entry && !nodes.empty()) nodes.back()->next = entry;`;
  if (driver.parserId === 'intersection') return `auto a = readListValues(), b = readListValues(); string marker; if (!getline(cin, marker)) return 1; vector<ListNode*> nodes; ListNode* headA = buildList(a, nodes); ListNode* headB = nullptr; ListNode* shared = nullptr; if (marker == "null") { headB = buildList(b, nodes); } else { int value = stoi(marker); auto itA = find(a.begin(), a.end(), value), itB = find(b.begin(), b.end(), value); if (itA == a.end() || itB == b.end()) return 1; shared = nodes.at(distance(a.begin(), itA)); vector<int> prefix(b.begin(), itB); vector<ListNode*> prefixNodes; headB = buildList(prefix, prefixNodes); if (prefixNodes.empty()) headB = shared; else prefixNodes.back()->next = shared; }`;
  if (driver.parserId === 'list-array') return `int count; if (!(cin >> count) || count < 0 || count > 10000) return 1; string rest; getline(cin, rest); vector<ListNode*> lists; vector<ListNode*> nodes; for (int i = 0; i < count; ++i) lists.push_back(buildList(readListValues(), nodes)); auto original = snapshot(nodes);`;
  throw new Error('Unknown linked-list parser');
}
