// Hidden support for the versioned problem-contract corrections.
export const correctedCpp = `string fromHex(const string& hex) {
    if (hex == "-") return "";
    string result;
    for (size_t i = 0; i + 1 < hex.size(); i += 2) {
        result.push_back(char(stoi(hex.substr(i, 2), nullptr, 16)));
    }
    return result;
}
string toHex(const string& value) {
    static const char* digits = "0123456789abcdef";
    if (value.empty()) return "-";
    string result;
    for (unsigned char byte : value) { result.push_back(digits[byte >> 4]); result.push_back(digits[byte & 15]); }
    return result;
}
void emitCodecStrings(const vector<string>& original, const vector<string>& decoded) {
    if (decoded != original) { cout << "__INVALID_CODEC__"; return; }
    cout << decoded.size();
    for (const string& value : decoded) cout << '\\n' << toHex(value);
}
struct RandomNode {
    int val; RandomNode* next; RandomNode* random;
    RandomNode(int value = 0) : val(value), next(nullptr), random(nullptr) {}
};
void emitRandomCopy(RandomNode* copy, const vector<RandomNode*>& originals,
                    const vector<int>& values, const vector<int>& randomIndices) {
    size_t n = originals.size();
    unordered_set<RandomNode*> source(originals.begin(), originals.end());
    for (size_t i = 0; i < n; ++i) {
        if (originals[i]->val != values[i] || originals[i]->next != (i + 1 < n ? originals[i + 1] : nullptr) ||
            originals[i]->random != (randomIndices[i] < 0 ? nullptr : originals[randomIndices[i]])) {
            cout << "__INVALID_RANDOM_LIST__"; return;
        }
    }
    vector<RandomNode*> copies; unordered_set<RandomNode*> seen;
    for (RandomNode* node = copy; node; node = node->next) {
        if (copies.size() >= 10000 || source.count(node) || !seen.insert(node).second || copies.size() >= n ||
            node->val != values[copies.size()]) { cout << "__INVALID_RANDOM_LIST__"; return; }
        copies.push_back(node);
    }
    if (copies.size() != n) { cout << "__INVALID_RANDOM_LIST__"; return; }
    for (size_t i = 0; i < n; ++i) if (copies[i]->random != (randomIndices[i] < 0 ? nullptr : copies[randomIndices[i]])) {
        cout << "__INVALID_RANDOM_LIST__"; return;
    }
    cout << n;
    for (size_t i = 0; i < n; ++i) cout << '\\n' << values[i] << ' ' << randomIndices[i];
}
struct DoublyNode {
    int val; DoublyNode* prev; DoublyNode* next; DoublyNode* child;
    DoublyNode(int value = 0) : val(value), prev(nullptr), next(nullptr), child(nullptr) {}
};
void emitMultilevel(DoublyNode* result, const vector<DoublyNode*>& nodes,
                    const vector<int>& values, const vector<DoublyNode*>& expectedOrder) {
    if (result != (nodes.empty() ? nullptr : nodes[0])) { cout << "__INVALID_MULTILEVEL__"; return; }
    unordered_map<DoublyNode*, int> original;
    for (size_t i = 0; i < nodes.size(); ++i) original[nodes[i]] = values[i];
    DoublyNode* previous = nullptr; vector<int> flattened;
    for (size_t i = 0; i < expectedOrder.size(); ++i) {
        DoublyNode* node = expectedOrder[i];
        if (node->val != original[node] || node->prev != previous || node->child ||
            node->next != (i + 1 < expectedOrder.size() ? expectedOrder[i + 1] : nullptr)) {
            cout << "__INVALID_MULTILEVEL__"; return;
        }
        flattened.push_back(node->val); previous = node;
    }
    printVector(flattened);
}
`;

export function correctedReader(driver) {
  if (driver.parserId === 'codec-strings') return `int count; if (!(cin >> count) || count < 0 || count > 10000) return 1; string rest; getline(cin, rest); vector<string> strs; size_t total = 0; for (int i = 0; i < count; ++i) { string hex; if (!getline(cin, hex) || (hex != "-" && (hex.size() % 2 || hex.find_first_not_of("0123456789abcdefABCDEF") != string::npos))) return 1; string value = fromHex(hex); total += value.size(); if (total > 1000000) return 1; strs.push_back(value); }`;
  if (driver.parserId === 'random-list') return `int count; if (!(cin >> count) || count < 0 || count > 10000) return 1; vector<RandomNode*> nodes; vector<int> originalValues, randomIndices; for (int i = 0; i < count; ++i) { int value, index; if (!(cin >> value >> index) || index < -1 || index >= count) return 1; nodes.push_back(new RandomNode(value)); originalValues.push_back(value); randomIndices.push_back(index); } for (int i = 0; i < count; ++i) { nodes[i]->next = i + 1 < count ? nodes[i + 1] : nullptr; nodes[i]->random = randomIndices[i] < 0 ? nullptr : nodes[randomIndices[i]]; } RandomNode* head = count ? nodes[0] : nullptr;`;
  if (driver.parserId === 'multilevel-list') return `int count, headIndex; if (!(cin >> count >> headIndex) || count < 0 || count > 10000 || headIndex != (count ? 0 : -1)) return 1; vector<DoublyNode*> nodes; vector<int> originalValues, nextIndex, childIndex; for (int i = 0; i < count; ++i) { int value, next, child; if (!(cin >> value >> next >> child) || next < -1 || next >= count || child < -1 || child >= count) return 1; nodes.push_back(new DoublyNode(value)); originalValues.push_back(value); nextIndex.push_back(next); childIndex.push_back(child); } for (int i = 0; i < count; ++i) { if (nextIndex[i] >= 0) { nodes[i]->next = nodes[nextIndex[i]]; nodes[nextIndex[i]]->prev = nodes[i]; } if (childIndex[i] >= 0) nodes[i]->child = nodes[childIndex[i]]; } vector<DoublyNode*> expectedOrder; unordered_set<DoublyNode*> visited; function<void(int)> walk = [&](int index) { if (index < 0 || visited.count(nodes[index])) return; visited.insert(nodes[index]); expectedOrder.push_back(nodes[index]); walk(childIndex[index]); walk(nextIndex[index]); }; if (count) walk(0); if (expectedOrder.size() != nodes.size()) return 1; DoublyNode* head = count ? nodes[0] : nullptr;`;
  throw new Error('Unknown corrected parser');
}
