// Shared headers for function-style C++17 solutions. Kept out of editor templates.
const headers = [
  'algorithm', 'array', 'bitset', 'cctype', 'cerrno', 'cfloat', 'chrono',
  'climits', 'cmath', 'cstddef', 'cstdint', 'cstdio', 'cstdlib', 'cstring',
  'deque', 'functional', 'iomanip', 'iostream', 'iterator', 'limits',
  'list', 'map', 'memory', 'numeric', 'queue', 'set', 'sstream', 'stack',
  'string', 'tuple', 'type_traits', 'unordered_map', 'unordered_set',
  'utility', 'vector',
];

export const cpp17Preamble = `${headers.map(header => `#include <${header}>`).join('\n')}\nusing namespace std;\n`;
