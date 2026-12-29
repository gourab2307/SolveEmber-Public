import { execute } from '../config/database.js';
import { getDriver, publicFunctionDetails } from '../judge/driver-registry.js';
import { parseOracleCase } from '../judge/drivers/oracle-functions.js';

const completed = "'Accepted','Wrong Answer','Compilation Error','Runtime Error','Time Limit Exceeded','Memory Limit Exceeded'";
const listColumns = userId => `p.problem_id, p.title, p.slug, p.difficulty, p.topic, p.created_at,
  ${userId ? "EXISTS(SELECT 1 FROM submissions s WHERE s.user_id=? AND s.problem_id=p.problem_id AND s.status='Accepted')" : '0'} AS is_solved,
  ${userId ? `COALESCE((SELECT SUM(s.status IN (${completed})) FROM submissions s WHERE s.user_id=? AND s.problem_id=p.problem_id),0)` : '0'} AS user_attempts,
  (SELECT ROUND(AVG(s.status='Accepted')*100,1) FROM submissions s WHERE s.problem_id=p.problem_id AND s.status IN (${completed})) AS acceptance_rate`;
const detailColumns = `problem_id, title, slug, description, difficulty, topic,
  constraints_text, sample_input, sample_output, starter_code_cpp, created_at`;

export function createProblemService(query = execute) {
  return {
    async list({ topic, difficulty, search, page, limit, userId }) {
      const conditions = [];
      const parameters = [];
      if (topic) {
        conditions.push('p.topic = ?');
        parameters.push(topic);
      }
      if (difficulty) {
        conditions.push('p.difficulty = ?');
        parameters.push(difficulty);
      }
      if (search) {
        conditions.push("p.title LIKE ? ESCAPE '\\\\'");
        parameters.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
      }
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const [countRows] = await query(`SELECT COUNT(*) AS count FROM problems p ${where}`, parameters);
      const count = Number(countRows[0].count);
      let sql = `SELECT ${listColumns(userId)} FROM problems p ${where} ORDER BY p.problem_id ASC`;
      const listParameters = [...(userId ? [userId,userId] : []), ...parameters];
      if (limit !== undefined) {
        const offset = (page - 1) * limit;
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200 || !Number.isSafeInteger(offset) || offset < 0) throw new Error('Invalid pagination');
        // TiDB rejects prepared LIMIT/OFFSET parameters; both values are validated integers.
        sql += ` LIMIT ${limit} OFFSET ${offset}`;
      }
      const [rows] = await query(sql, listParameters);
      return { data: rows.map(row => ({ ...row, is_solved: Boolean(row.is_solved),
        user_attempts: Number(row.user_attempts), acceptance_rate: row.acceptance_rate == null ? null : Number(row.acceptance_rate) })),
        count, ...(limit !== undefined ? { page, limit } : {}) };
    },

    async metadata() {
      const [rows] = await query('SELECT DISTINCT topic FROM problems ORDER BY topic ASC');
      return { topics: rows.map(row => row.topic), difficulties: ['Easy', 'Medium', 'Hard'] };
    },

    async detail(identifier) {
      const byId = /^\d+$/.test(identifier);
      const [rows] = await query(`SELECT ${detailColumns} FROM problems WHERE ${byId ? 'problem_id' : 'slug'} = ?`,
        [byId ? Number(identifier) : identifier]);
      if (!rows.length) return null;
      const problem = rows[0];
      const [samples] = await query(
        `SELECT test_case_id, input_data, expected_output, explanation
         FROM test_cases WHERE problem_id = ? AND is_sample = 1 ORDER BY test_case_id ASC`,
        [problem.problem_id]);
      const driver = getDriver(problem.problem_id, problem.slug);
      const oracleProblem = problem.problem_id === 46 || problem.problem_id === 56;
      const formatValue = value => Array.isArray(value) ? `[${value.map(formatValue).join(', ')}]` : typeof value === 'bigint' ? value.toString() : JSON.stringify(value);
      const visibleSamples = driver ? samples.map(sample => ({ ...sample,
        ...(driver.oracle ? { input_data: String(driver.parser(sample.input_data).n) } : {}),
        display_input: Object.entries(driver.parser(sample.input_data)).map(([name, value]) => `${name} = ${formatValue(value)}`).join('\n'),
        display_output: driver.comparison === 'stateful' ? formatValue(driver.id === 130
          ? [null, ...sample.expected_output.trim().split(/\s+/).map(Number)]
          : [...Array(driver.parser(sample.input_data).operations.length - 1).fill(null), Number(sample.expected_output.trim())])
          : driver.comparison === 'codec-strings' ? formatValue(driver.parser(sample.expected_output).strs)
          : driver.comparison === 'random-list' ? formatValue(driver.parser(sample.expected_output).nodes)
          : driver.comparison === 'empty-zero-vector' && sample.expected_output.trim() === '0' ? '[]'
          : driver.comparison === 'topological-order' && sample.expected_output.trim() === '0' ? '[]'
          : driver.comparison === 'topological-order' ? `[${sample.expected_output.trim().split(/\s+/).join(', ')}]`
          : driver.comparison === 'graph-paths' && sample.expected_output.trim() === '0' ? '[]'
          : driver.comparison === 'graph-paths' ? formatValue(sample.expected_output.trim().split(/\r?\n/).map(path => path.trim().split(/\s+/).map(Number)))
          : driver.comparison === 'tree-paths' && sample.expected_output.trim() === '0' ? '[]'
          : driver.comparison === 'tree-paths' ? formatValue(sample.expected_output.trim().split(/\r?\n/).map(row => row.trim().split(/\s+/).map(Number)))
          : driver.comparison === 'tree-level' ? formatValue(sample.expected_output.trim() ? sample.expected_output.trim().split(/\s+/).map(token => token === 'null' ? null : Number(token)) : [])
          : driver.comparison === 'anagram-groups' ? formatValue(sample.expected_output.trim().split(/\r?\n/).map(row => row.trim().split(/\s+/)))
          : driver.comparison === 'unordered-triplets' && sample.expected_output.trim() === '0' ? '[]'
          : driver.comparison === 'unordered-triplets' ? formatValue(sample.expected_output.trim().split(/\r?\n/).map(row => row.trim().split(/\s+/).map(Number)))
          : driver.comparison === 'vector' || driver.comparison === 'two-sum' || driver.comparison === 'empty-zero-vector'
          ? `[${sample.expected_output.trim().split(/\s+/).join(', ')}]`
          : driver.comparison === 'matrix-lines' ? formatValue(sample.expected_output.trim().split(/\r?\n/).map(row => row.trim().split(/\s+/).map(Number)))
            : driver.comparison === 'char-matrix-lines' ? formatValue(sample.expected_output.trim().split(/\r?\n/).map(row => row.trim().split(/\s+/)))
            : sample.expected_output,
      })) : oracleProblem ? samples.map(sample => ({ ...sample, input_data: String(parseOracleCase(sample.input_data).n),
        display_input: `n = ${parseOracleCase(sample.input_data).n}`, display_output: sample.expected_output })) : samples;
      const details = publicFunctionDetails(problem.problem_id, problem.slug);
      const instructions = {
        1: 'Return the two zero-based indices as a vector.',
        2: 'Return true if the phrase is a palindrome, or false otherwise.',
        3: 'Return the index if target exists; otherwise return -1.',
        15: 'Modify nums in place to move zeroes to the end while preserving non-zero order. Return nothing.',
        50: 'Return true if target is in the matrix, or false otherwise.',
      };
      const pilotDescription = driver ? ({
        1: 'Given an array of integers nums and an integer target, find the two distinct indices whose values add to target. Each input has exactly one solution.',
        2: 'A phrase is a palindrome if its letters and digits read the same in both directions after ignoring case and non-alphanumeric characters.',
        3: 'Given an ascending sorted array nums and a target, search for the target.',
        15: 'Given an integer array nums, move all zeroes to its end while preserving the relative order of non-zero values.',
        50: 'Given a matrix with sorted rows, where each row starts above the previous row’s last value, search for target.',
      })[problem.problem_id] : null;
      const correctedDescriptions = {
        41: 'Design a Codec with encode(vector<string>& strs) and decode(string data). The judge decodes the encoded result using a fresh Codec object and checks that every string is preserved, including empty strings and special characters. Custom input uses a count followed by one UTF-8 hex string per line; use - for an empty string.',
        117: 'Deep-copy the linked list, preserving next and random pointers without reusing input nodes. Input uses a count followed by value and zero-based random index per node; -1 means null.',
        120: 'Flatten the multilevel doubly linked list in depth-first order, preserving node identity and values. Set all child pointers to null and maintain both next and prev links. Input uses count and head index, then value, next index and child index per node; -1 means null.',
      };
      const oracleDescriptions = {
        46: 'Given n versions numbered 1 through n, return the first bad version. Call bool isBadVersion(int version) to ask whether a version is bad. The judge supplies the answer privately at runtime. Each execution permits at most 64 oracle calls.',
        56: 'Guess the selected number from 1 through n. Call int guess(int number): 0 means correct, 1 means the selected number is higher, and -1 means it is lower. The judge supplies the answer privately at runtime. Each execution permits at most 64 oracle calls.',
      };
      const description = oracleProblem ? oracleDescriptions[problem.problem_id]
        : driver && correctedDescriptions[problem.problem_id] ? correctedDescriptions[problem.problem_id]
        : pilotDescription ? `${pilotDescription}\n\n${instructions[problem.problem_id]}`
        : driver ? `${problem.description}\n\n${driver.parserId === 'stateful' ? 'Implement the class methods. Custom input may use one operation per line, starting with the class name; for example, MinStack followed by push 5 and getMin. The object persists through the operation sequence.' : driver.className === 'Codec' ? 'Implement both Codec methods so the deserialized tree matches the original.' : driver.returnType === 'void' ? `Modify ${driver.parameters[0].name} in place. Return nothing.` : `Return the ${driver.returnType} result from ${driver.functionName}.`}`
          : problem.description;
      return { ...problem, ...(oracleProblem ? { sample_input: String(parseOracleCase(problem.sample_input).n) } : {}), ...details, description, sample_test_cases: visibleSamples, user_progress: null,
        is_solved: false, user_attempts: 0 };
    },
  };
}

export const problemService = createProblemService();
