// Presentation only. These helpers never affect output validation or verdicts.
const valueText = value => Array.isArray(value) ? '[' + value.map(valueText).join(', ') + ']'
  : typeof value === 'bigint' ? value.toString() : JSON.stringify(value);
const tokens = text => text.trim() ? text.trim().split(/\s+/) : [];
const numbers = text => tokens(text).map(token => {
  if (!/^-?\d+$/.test(token) || !Number.isSafeInteger(Number(token))) throw new Error('Invalid display number');
  return Number(token);
});
const numericRows = text => text.trim() ? text.trim().split(/\r?\n/).map(numbers) : [];

export function displayInput(driver, input) {
  try {
    const parsed = driver.parser(input);
    if (driver.oracle) return 'n = ' + parsed.n;
    return Object.entries(parsed).map(([name, value]) => name + ' = ' + valueText(value)).join('\n');
  } catch { return driver.oracle ? 'Input unavailable' : input; }
}

export function displayOutput(driver, output, input = '') {
  if (output === null || output === undefined) return null;
  const text = String(output).trim(), kind = driver.comparison;
  try {
    if (kind === 'stateful') {
      if (text.startsWith('[')) return valueText(JSON.parse(text));
      const operations = driver.parser(input).operations;
      const values = numbers(text);
      if (driver.id !== 130 && values.length !== 1) throw new Error('Invalid stateful display output');
      return valueText(driver.id === 130
        ? [null, ...values]
        : [...Array(operations.length - 1).fill(null), values[0]]);
    }
    if (kind === 'codec-strings') return valueText(driver.parser(text).strs);
    if (kind === 'random-list') return valueText(driver.parser(text).nodes);
    if (['graph-paths', 'tree-paths', 'unordered-triplets', 'matrix-lines', 'queue-reconstruction'].includes(kind))
      return valueText(text === '0' && ['graph-paths', 'tree-paths', 'unordered-triplets'].includes(kind) ? [] : numericRows(text));
    if (kind === 'anagram-groups' || kind === 'string-matrix-lines')
      return valueText(text ? text.split(/\r?\n/).map(row => tokens(row)) : []);
    if (kind === 'char-matrix-lines') return valueText(text ? text.split(/\r?\n/).map(row => tokens(row)) : []);
    if (kind === 'tree-level') return valueText(tokens(text).map(token => token === 'null' ? null : numbers(token)[0]));
    if (kind === 'string-vector') return valueText(tokens(text));
    if (kind === 'empty-zero-vector' || kind === 'topological-order') return valueText(text === '0' ? [] : numbers(text));
    if (['vector', 'two-sum', 'parity-partition', 'top-k-frequency'].includes(kind))
      return valueText(numbers(text));
    if (kind === 'string' && driver.returnType === 'string' || kind === 'longest-palindrome' || kind === 'frequency-sort')
      return JSON.stringify(text);
    return text;
  } catch { return String(output); }
}
