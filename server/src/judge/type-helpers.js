const integer = token => { if (!/^-?\d+$/.test(token ?? '')) throw new Error('Invalid integer'); const value = Number(token); if (!Number.isSafeInteger(value)) throw new Error('Invalid integer'); return value; };
export const integers = text => { const parts = text.trim().split(/\s+/); return text.trim() ? parts.map(integer) : []; };
export const lines = text => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
export function vectorTarget(text) { const parts = lines(text); if (parts.length !== 2) throw new Error('Expected vector and target'); const nums = integers(parts[0]); const target = integer(parts[1].trim()); return { nums, target }; }
export function matrixTarget(text) { const parts = lines(text); const header = integers(parts.shift() ?? ''); if (header.length !== 3) throw new Error('Invalid matrix header'); const [rows, columns, target] = header; if (rows < 0 || columns < 0 || parts.length !== rows) throw new Error('Invalid matrix dimensions'); const matrix = parts.map(row => integers(row)); if (matrix.some(row => row.length !== columns)) throw new Error('Invalid matrix row'); return { matrix, target }; }
export const serializeVector = values => values.join(' ');
export const serializeBoolean = value => value ? 'true' : 'false';
export const serializeInteger = value => String(value);
export function scalarInteger(text) { const parts = lines(text); if (parts.length !== 1) throw new Error('Expected one integer'); return integer(parts[0].trim()); }
export function integerVector(text) { const parts = lines(text); if (parts.length !== 1) throw new Error('Expected one integer vector'); return integers(parts[0]); }
export function twoStrings(text) { const parts = lines(text); if (parts.length !== 2) throw new Error('Expected two strings'); return parts; }
export function vectorAndInteger(text) { const parts = lines(text); if (parts.length !== 2) throw new Error('Expected vector and integer'); return [integers(parts[0]), integer(parts[1].trim())]; }
export function longLong(text) {
  if (!/^-?\d+$/.test(text.trim())) throw new Error('Invalid 64-bit integer');
  const value = BigInt(text.trim());
  if (value < -(1n << 63n) || value > (1n << 63n) - 1n) throw new Error('64-bit integer out of range');
  return value;
}
export function finiteDouble(text) {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text.trim())) throw new Error('Invalid floating-point value');
  const value = Number(text.trim());
  if (!Number.isFinite(value)) throw new Error('Non-finite floating-point value');
  return value;
}
export function strictBoolean(text) { if (!/^(true|false)$/.test(text.trim())) throw new Error('Invalid boolean'); return text.trim() === 'true'; }
export function longLongVector(text) { const parts = lines(text); if (parts.length !== 1) throw new Error('Expected one 64-bit vector'); return parts[0].trim() ? parts[0].trim().split(/\s+/).map(longLong) : []; }
export function stringVector(text) { const parts = lines(text); if (parts.length !== 1) throw new Error('Expected one string vector'); return parts[0].trim() ? parts[0].trim().split(/\s+/) : []; }
export function integerMatrix(text) {
  const parts = lines(text); const dimensions = integers(parts.shift() ?? '');
  if (dimensions.length !== 2 || dimensions.some(value => value < 0) || parts.length !== dimensions[0]) throw new Error('Invalid matrix dimensions');
  const rows = parts.map(integers);
  if (rows.some(row => row.length !== dimensions[1])) throw new Error('Invalid matrix row');
  return rows;
}
export function twoIntegerVectors(text) { const parts = lines(text); if (parts.length !== 2) throw new Error('Expected two vectors'); return parts.map(integers); }
export function vectorAndTwoIntegers(text) { const parts = lines(text); if (parts.length !== 3) throw new Error('Expected vector and two integers'); return [integers(parts[0]), integer(parts[1].trim()), integer(parts[2].trim())]; }
export function twoScalarIntegers(text) { const parts = lines(text); if (parts.length !== 1) throw new Error('Expected one line with two integers'); const values = integers(parts[0]); if (values.length !== 2) throw new Error('Expected two integers'); return values; }
export function countedIntegerRows(text, width = 2) {
  const parts = lines(text), count = integer(parts.shift()?.trim());
  if (count < 0 || parts.length !== count) throw new Error('Invalid row count');
  const rows = parts.map(integers);
  if (rows.some(row => row.length !== width)) throw new Error('Invalid row width');
  return rows;
}
export function integerTriangle(text) {
  const parts = lines(text), count = integer(parts.shift()?.trim());
  if (count < 0 || parts.length !== count) throw new Error('Invalid triangle height');
  const rows = parts.map(integers);
  if (rows.some((row, index) => row.length !== index + 1)) throw new Error('Invalid triangle row');
  return rows;
}
export function characterMatrix(text) {
  const parts = lines(text), dimensions = integers(parts.shift() ?? '');
  if (dimensions.length !== 2 || dimensions.some(value => value < 0) || parts.length !== dimensions[0]) throw new Error('Invalid grid dimensions');
  const grid = parts.map(row => row.trim().split(/\s+/));
  if (grid.some(row => row.length !== dimensions[1] || row.some(cell => cell.length !== 1))) throw new Error('Invalid grid row');
  return grid;
}
export function integerAndTwoVectors(text) { const parts = lines(text); if (parts.length !== 3) throw new Error('Expected integer and two vectors'); return [integer(parts[0].trim()), integers(parts[1]), integers(parts[2])]; }
export function stringAndWords(text) { const parts = lines(text); if (parts.length !== 2) throw new Error('Expected string and word list'); return [parts[0], parts[1].trim() ? parts[1].trim().split(/\s+/) : []]; }
export function charactersAndInteger(text) { const parts = lines(text); if (parts.length !== 2) throw new Error('Expected characters and integer'); const chars = parts[0].trim().split(/\s+/); if (chars.some(char => char.length !== 1)) throw new Error('Invalid character'); return [chars, integer(parts[1].trim())]; }
export function countedRowsAndInteger(text) {
  const parts = lines(text), header = integers(parts.shift() ?? '');
  if (header.length !== 2 || header[0] < 0 || parts.length !== header[0]) throw new Error('Invalid row header');
  const rows = parts.map(integers); if (rows.some(row => row.length !== 2)) throw new Error('Invalid pair row');
  return [rows, header[1]];
}
