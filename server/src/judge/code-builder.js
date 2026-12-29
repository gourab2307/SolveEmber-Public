import { getDriver } from './driver-registry.js';
import { cpp17Preamble } from './cpp17-preamble.js';
import { linkedListCpp, linkedListReader } from './linked-list-cpp.js';
import { treeCpp, treeReader } from './tree-cpp.js';
import { graphCpp, graphReader } from './graph-cpp.js';
import { correctedCpp, correctedReader } from './corrected-cpp.js';
import { oracleDeclarations, oracleImplementation, oracleReader } from './oracle-cpp.js';
const helpers = `template<class T> void printVector(const vector<T>& values) { for (size_t i = 0; i < values.size(); ++i) { if (i) cout << ' '; cout << values[i]; } }\ntemplate<class T> void printMatrix(const vector<vector<T>>& rows) { for (size_t i = 0; i < rows.size(); ++i) { if (i) cout << '\\n'; printVector(rows[i]); } }\n`;
const readers = {
  'vector-target': `string row; getline(cin, row); istringstream stream(row); vector<int> nums; int value; while (stream >> value) nums.push_back(value); int target; if (!(cin >> target)) return 1;`,
  'raw-string': `string s; getline(cin, s);`,
  vector: `vector<int> nums; int value; while (cin >> value) nums.push_back(value);`,
  'matrix-target': `int rows, columns, target; if (!(cin >> rows >> columns >> target) || rows < 0 || columns < 0) return 1; vector<vector<int>> matrix(rows, vector<int>(columns)); for (auto& row : matrix) for (auto& value : row) if (!(cin >> value)) return 1;`,
};
function simpleReader(driver) {
  const [first, second] = driver.parameters.map(parameter => parameter.name);
  if (driver.parserId === 'int') return `int ${first}; if (!(cin >> ${first})) return 1;`;
  if (driver.parserId === 'long-long') return `long long ${first}; if (!(cin >> ${first})) return 1;`;
  if (driver.parserId === 'double') return `double ${first}; if (!(cin >> ${first})) return 1;`;
  if (driver.parserId === 'bool') return `bool ${first}; cin >> boolalpha >> ${first}; if (!cin) return 1;`;
  if (driver.parserId === 'string') return `string ${first}; getline(cin, ${first});`;
  if (driver.parserId === 'two-strings') return `string ${first}, ${second}; getline(cin, ${first}); getline(cin, ${second});`;
  if (driver.parserId === 'vector' || driver.parserId === 'vector-int') return `string row; getline(cin, row); istringstream stream(row); vector<int> ${first}; int value; while (stream >> value) ${first}.push_back(value);${second ? ` int ${second}; if (!(cin >> ${second})) return 1;` : ''}`;
  if (driver.parserId === 'long-vector' || driver.parserId === 'string-vector') { const type = driver.parserId === 'long-vector' ? 'long long' : 'string'; return `string row; getline(cin, row); istringstream stream(row); vector<${type}> ${first}; ${type} value; while (stream >> value) ${first}.push_back(value);`; }
  if (driver.parserId === 'matrix') return `int rows, columns; if (!(cin >> rows >> columns) || rows < 0 || columns < 0) return 1; vector<vector<int>> ${first}(rows, vector<int>(columns)); for (auto& row : ${first}) for (int& value : row) if (!(cin >> value)) return 1;`;
  if (driver.parserId === 'char-matrix') return `int rows, columns; if (!(cin >> rows >> columns) || rows < 0 || columns < 0) return 1; vector<vector<char>> ${first}(rows, vector<char>(columns)); for (auto& row : ${first}) for (char& value : row) if (!(cin >> value)) return 1;`;
  if (driver.parserId === 'counted-pairs') return `int count; if (!(cin >> count) || count < 0) return 1; vector<vector<int>> ${first}(count, vector<int>(2)); for (auto& row : ${first}) for (int& value : row) if (!(cin >> value)) return 1;`;
  if (driver.parserId === 'triangle') return `int count; if (!(cin >> count) || count < 0) return 1; vector<vector<int>> ${first}; for (int i = 0; i < count; ++i) { vector<int> row(i + 1); for (int& value : row) if (!(cin >> value)) return 1; ${first}.push_back(row); }`;
  if (driver.parserId === 'two-vectors') return `string firstRow, secondRow; getline(cin, firstRow); getline(cin, secondRow); istringstream a(firstRow), b(secondRow); vector<int> ${first}, ${second}; int value; while (a >> value) ${first}.push_back(value); while (b >> value) ${second}.push_back(value);`;
  if (driver.parserId === 'vector-int-int') return `string row; getline(cin, row); istringstream stream(row); vector<int> ${first}; int value; while (stream >> value) ${first}.push_back(value); int ${second}, ${driver.parameters[2].name}; if (!(cin >> ${second} >> ${driver.parameters[2].name})) return 1;`;
  if (driver.parserId === 'vector-int-reversed') return `string row; getline(cin, row); istringstream stream(row); vector<int> ${second}; int value; while (stream >> value) ${second}.push_back(value); int ${first}; if (!(cin >> ${first})) return 1;`;
  if (driver.parserId === 'int-int') return `int ${first}, ${second}; if (!(cin >> ${first} >> ${second})) return 1;`;
  if (driver.parserId === 'int-two-vectors') return `int ${first}; if (!(cin >> ${first})) return 1; string ignored, aRow, bRow; getline(cin, ignored); getline(cin, aRow); getline(cin, bRow); istringstream a(aRow), b(bRow); vector<int> ${second}, ${driver.parameters[2].name}; int value; while (a >> value) ${second}.push_back(value); while (b >> value) ${driver.parameters[2].name}.push_back(value);`;
  if (driver.parserId === 'string-words') return `string ${first}, row; getline(cin, ${first}); getline(cin, row); istringstream stream(row); vector<string> ${second}; string word; while (stream >> word) ${second}.push_back(word);`;
  if (driver.parserId === 'char-vector-int') return `string row; getline(cin, row); istringstream stream(row); vector<char> ${first}; char value; while (stream >> value) ${first}.push_back(value); int ${second}; if (!(cin >> ${second})) return 1;`;
  if (driver.parserId === 'counted-pairs-int') return `int count, ${second}; if (!(cin >> count >> ${second}) || count < 0) return 1; vector<vector<int>> ${first}(count, vector<int>(2)); for (auto& row : ${first}) for (int& value : row) if (!(cin >> value)) return 1;`;
  return null;
}
export function buildCode(problemId, slug, source) {
  const driver = getDriver(problemId, slug);
  if (!driver) throw new Error('Unsupported function driver');
  if (typeof source !== 'string') throw new TypeError('Source must be a string');
  const reader = driver.parserId === 'stateful' ? `string input((istreambuf_iterator<char>(cin)), istreambuf_iterator<char>()); istringstream inputStream(input); string firstLine; getline(inputStream, firstLine); if (!firstLine.empty() && firstLine.back() == '\\r') firstLine.pop_back(); bool trace = firstLine == "${driver.className}"; if (!trace && firstLine.empty()) return 1;` : driver.oracle ? oracleReader : driver.corrected ? correctedReader(driver) : driver.graph ? graphReader(driver) : driver.tree ? treeReader(driver) : driver.linked ? linkedListReader(driver) : driver.simple ? simpleReader(driver) : readers[driver.parserId];
  if (!reader) throw new Error('Unsupported driver input format');
  if (driver.parserId === 'stateful') {
    const branch = driver.methods.map(([name, result, args]) => {
      const argument = args ? 'int value; if (!(row >> value)) return 1; ' : '';
      const invoke = `solution.${name}(${args ? 'value' : ''})`;
      const output = result === 'void' ? `${invoke}; cout << "null";` : result === 'bool' ? `cout << (${invoke} ? "true" : "false");` : `cout << ${invoke};`;
      return `if (op == "${name}") { ${argument} string extra; if (row >> extra) return 1; ${output} }`;
    }).join(' else ');
    const legacy = driver.id === 130 ? 'bool first = true; int value; while (legacy >> value) { if (!first) cout << " "; first = false; cout << solution.next(value); } if (first) return 1;'
      : `int value; bool any = false; while (legacy >> value) { solution.push(value); any = true; } if (!any) return 1; cout << solution.${driver.final}();`;
    const call = `if (trace) { cout << "[null"; string line; while (getline(inputStream, line)) { istringstream row(line); string op; if (!(row >> op)) return 1; cout << ","; ${branch} else return 1; } cout << "]"; } else { istringstream legacy(input); ${legacy} }`;
    return `${cpp17Preamble}${helpers}\n#line 1 "solution.cpp"\n${source}\n#line 1 "driver.cpp"\nint main() { ios::sync_with_stdio(false); cin.tie(nullptr); ${reader} ${driver.className} solution; ${call} return 0; }\n`;
  }
  return `${cpp17Preamble}${helpers}${driver.linked ? linkedListCpp : ''}${driver.tree ? treeCpp : ''}${driver.graph ? graphCpp : ''}${driver.corrected ? correctedCpp : ''}${driver.oracle ? oracleDeclarations : ''}\n#line 1 "solution.cpp"\n${source}\n#line 1 "driver.cpp"\n${driver.oracle ? oracleImplementation : ''}int main() { ios::sync_with_stdio(false); cin.tie(nullptr); ${reader} ${driver.className ?? 'Solution'} solution; ${driver.call} return 0; }\n`;
}
