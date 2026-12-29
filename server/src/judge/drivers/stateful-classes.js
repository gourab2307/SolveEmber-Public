import { integers } from '../type-helpers.js';

const specs = [
  { id: 122, slug: 'min-stack', className: 'MinStack', methods: [['push', 'void', 'int val'], ['pop', 'void', ''], ['top', 'int', ''], ['getMin', 'int', '']], final: 'getMin', minimum: 1 },
  { id: 125, slug: 'implement-queue-using-stacks', className: 'MyQueue', methods: [['push', 'void', 'int x'], ['pop', 'int', ''], ['peek', 'int', ''], ['empty', 'bool', '']], final: 'pop', minimum: 1 },
  { id: 126, slug: 'implement-stack-using-queues', className: 'MyStack', methods: [['push', 'void', 'int x'], ['pop', 'int', ''], ['top', 'int', ''], ['empty', 'bool', '']], final: 'top', minimum: 1 },
  { id: 130, slug: 'online-stock-span', className: 'StockSpanner', methods: [['next', 'int', 'int price']], final: null, minimum: 1 },
];
const int32 = value => Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
function parse(spec, text) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Expected operations or values');
  if (trimmed.startsWith(spec.className)) {
    const rows = trimmed.split(/\r?\n/).map(row => row.trim());
    if (rows.length < 2 || rows.length > 10000 || rows[0] !== spec.className) throw new Error('Invalid operation trace');
    const trace = { operations: [spec.className], arguments: [[]] };
    let size = 0;
    for (let i = 1; i < rows.length; i++) {
      const parts = rows[i].split(/\s+/), name = parts[0], method = spec.methods.find(item => item[0] === name);
      if (!method || parts.length !== (method[2] ? 2 : 1) || (method[2] && !/^-?\d+$/.test(parts[1]))) throw new Error('Invalid operation or arguments');
      const args = method[2] ? [Number(parts[1])] : [];
      if (args.some(value => !int32(value))) throw new Error('Invalid operation or arguments');
      trace.operations.push(name); trace.arguments.push(args);
      if (name === 'push' || name === 'next') size++;
      else if (name === 'pop') { if (!size) throw new Error('Operation on empty container'); size--; }
      else if ((name === 'top' || name === 'peek' || name === 'getMin') && !size) throw new Error('Operation on empty container');
    }
    return { operations: trace.operations, arguments: trace.arguments };
  }
  if (!/^-?\d+(?:\s+-?\d+)*$/.test(trimmed)) throw new Error('Expected integer values');
  const values = integers(trimmed);
  if (values.length < spec.minimum || values.length > 10000 || values.some(value => !int32(value))) throw new Error('Invalid values');
  const action = spec.id === 130 ? 'next' : 'push';
  return { operations: [spec.className, ...values.map(() => action), ...(spec.final ? [spec.final] : [])], arguments: [[], ...values.map(value => [value]), ...(spec.final ? [[]] : [])] };
}
export const statefulDrivers = specs.map(spec => {
  const template = `class ${spec.className} {\npublic:\n    ${spec.className}() {\n\n    }\n${spec.methods.map(([name, result, args]) => `    ${result} ${name}(${args}) {\n\n    }`).join('\n')}\n};`;
  return Object.freeze({ ...spec, functionName: spec.className, returnType: 'class', parameters: [], parserId: 'stateful', parser: text => parse(spec, text), comparison: 'stateful', template, executionMode: 'function', templateVersion: 2 });
});
