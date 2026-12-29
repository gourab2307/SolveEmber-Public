// Guarded expansion of the corrected 421-case bank. No writes without --apply.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { config } from '../src/config/env.js';
import { databaseConnectionOptions } from '../src/config/database.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { drivers } from '../src/judge/drivers/definitions.js';

const root = new URL('../../database/cpp_migration/', import.meta.url);
const files = [
  ['migrations/07_hard_case_expansion.json', 100, 'Hard'],
  ['migrations/08_medium_cases_first_60.json', 176, 'Medium'],
  ['migrations/09_medium_cases_remaining_60.json', 172, 'Medium'],
  ['migrations/10_easy_cases_expansion.json', 113, 'Easy'],
];
const readJson = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const inputKey = row => JSON.stringify([row.problem_id, row.input_data]);
const same = (row, expected) => Number(row.test_case_id) === expected.test_case_id &&
  Number(row.problem_id) === expected.problem_id && row.input_data === expected.input_data &&
  row.expected_output === expected.expected_output && Number(row.is_sample) === Number(expected.is_sample) &&
  row.explanation === expected.explanation;

export async function loadExpandedCases() {
  const [problems, baseline] = await Promise.all([readJson('data/problems.json'), readJson('data/test_cases.json')]);
  if (problems.length !== 200 || baseline.length !== 421 || drivers.size !== 200) throw new Error('Unexpected seeded bank or driver count');
  const byId = new Map(problems.map(problem => [problem.problem_id, problem]));
  if (byId.size !== 200) throw new Error('Duplicate seeded problem ID');
  const seedTests = new Map(baseline.map(row => [row.test_case_id, row]));
  for (const name of ['05_problem_contract_corrections.json', '06_oracle_cases.json']) {
    const prior = await readJson('migrations/' + name);
    for (const item of [...prior.updates.map(row => row.after), ...prior.insertions]) {
      const seeded = seedTests.get(item.test_case_id);
      if (!seeded || ['problem_id', 'input_data', 'expected_output', 'is_sample', 'explanation'].some(field => seeded[field] !== item[field]))
        throw new Error('Corrected seed differs from prior migration ' + name);
    }
    for (const item of prior.problem_updates) {
      const seeded = byId.get(item.after.problem_id);
      if (!seeded || seeded.sample_input !== item.after.sample_input || seeded.sample_output !== item.after.sample_output)
        throw new Error('Corrected problem sample differs from prior migration ' + name);
    }
  }
  const expectedIds = new Map(['Easy', 'Medium', 'Hard'].map(level => [level, new Set(problems.filter(row => row.difficulty === level).map(row => row.problem_id))]));
  if (expectedIds.get('Easy').size !== 60 || expectedIds.get('Medium').size !== 120 || expectedIds.get('Hard').size !== 20) throw new Error('Unexpected problem difficulty distribution');
  const manifests = await Promise.all(files.map(async ([path, count, level]) => {
    const manifest = await readJson(path);
    if (manifest.version !== 1 || !Array.isArray(manifest.cases) || manifest.cases.length !== count ||
        manifest.cases.some(row => !expectedIds.get(level).has(row.problem_id))) throw new Error('Unexpected manifest ' + path);
    return manifest;
  }));
  const [hard, firstMedium, secondMedium, easy] = manifests;
  const mediumFirst = new Set(firstMedium.problem_ids), mediumSecond = new Set(secondMedium.problem_ids);
  if (mediumFirst.size !== 60 || mediumSecond.size !== 60 || [...mediumFirst].some(id => mediumSecond.has(id)) ||
      new Set([...mediumFirst, ...mediumSecond]).size !== 120 ||
      [...expectedIds.get('Medium')].some(id => !mediumFirst.has(id) && !mediumSecond.has(id)) ||
      JSON.stringify(easy.problem_ids) !== JSON.stringify([...expectedIds.get('Easy')].sort((a, b) => a - b)) ||
      hard.cases.some(row => !expectedIds.get('Hard').has(row.problem_id)) ||
      firstMedium.cases.some(row => !mediumFirst.has(row.problem_id)) ||
      secondMedium.cases.some(row => !mediumSecond.has(row.problem_id))) throw new Error('Manifest problem coverage differs from the seeded bank');
  const usedIds = new Set(), usedInputs = new Set();
  const validate = row => {
    const problem = byId.get(row.problem_id), driver = drivers.get(row.problem_id);
    if (!problem || !driver || driver.slug !== problem.slug || typeof row.input_data !== 'string' ||
        typeof row.expected_output !== 'string') throw new Error('Invalid case for problem ' + row.problem_id);
    const key = inputKey(row);
    if (usedInputs.has(key)) throw new Error('Duplicate or conflicting input for problem ' + row.problem_id);
    usedInputs.add(key);
    try { driver.parser(row.input_data); } catch { throw new Error('Driver rejected input for problem ' + row.problem_id); }
  };
  for (const row of baseline) {
    if (!Number.isInteger(row.test_case_id) || row.test_case_id < 1 || row.test_case_id > 421 ||
        usedIds.has(row.test_case_id) || typeof row.explanation !== 'string') throw new Error('Unexpected baseline test ID or explanation');
    usedIds.add(row.test_case_id); validate(row);
  }
  if (usedIds.size !== 421) throw new Error('Baseline test IDs are incomplete');
  const additions = manifests.flatMap(manifest => manifest.cases).map((row, index) => {
    if (row.is_sample !== false || typeof row.coverage_reason !== 'string' || !row.coverage_reason.trim() ||
        'test_case_id' in row) throw new Error('Invalid hidden expansion case for problem ' + row.problem_id);
    validate(row);
    return { test_case_id: 422 + index, problem_id: row.problem_id, input_data: row.input_data,
      expected_output: row.expected_output, is_sample: 0, explanation: row.coverage_reason };
  });
  if (additions.length !== 561 || additions.at(-1).test_case_id !== 982) throw new Error('Unexpected expansion count');
  const counts = new Map(problems.map(row => [row.problem_id, baseline.filter(item => item.problem_id === row.problem_id).length]));
  for (const row of additions) counts.set(row.problem_id, counts.get(row.problem_id) + 1);
  if (problems.some(row => counts.get(row.problem_id) < ({ Easy: 4, Medium: 5, Hard: 7 })[row.difficulty])) throw new Error('Insufficient projected coverage');
  return { problems, baseline, additions };
}

async function activityCounts(connection) {
  const counts = {};
  for (const table of ['users', 'submissions', 'submission_results', 'submission_audit', 'user_progress']) {
    const [[row]] = await connection.execute('SELECT COUNT(*) AS count FROM ' + table);
    counts[table] = Number(row.count);
  }
  return counts;
}

export async function inspectExpandedCases(connection, expansion, { lock = false } = {}) {
  const [[{ database }]] = await connection.execute('SELECT DATABASE() AS `database`');
  if (database !== 'codebench_cpp') throw new Error('Target must be codebench_cpp');
  const [problemRows] = await connection.execute('SELECT problem_id, difficulty FROM problems ORDER BY problem_id');
  if (problemRows.length !== 200 || problemRows.some((row, index) =>
    Number(row.problem_id) !== expansion.problems[index].problem_id ||
    row.difficulty !== expansion.problems[index].difficulty)) throw new Error('Problem IDs or difficulties differ from the seed');
  const [rows] = await connection.execute('SELECT test_case_id, problem_id, input_data, expected_output, is_sample, explanation FROM test_cases ORDER BY test_case_id' + (lock ? ' FOR UPDATE' : ''));
  const expected = new Map([...expansion.baseline, ...expansion.additions].map(row => [row.test_case_id, row]));
  const found = new Set(), inputKeys = new Set();
  let publicCount = 0, hiddenCount = 0;
  for (const row of rows) {
    const id = Number(row.test_case_id), wanted = expected.get(id);
    if (!wanted || found.has(id) || !same(row, wanted)) throw new Error('Unexpected or modified test case ' + id);
    const key = inputKey(row);
    if (inputKeys.has(key)) throw new Error('Duplicate database input for problem ' + row.problem_id);
    found.add(id); inputKeys.add(key);
    if (Number(row.is_sample)) publicCount++; else hiddenCount++;
  }
  if (expansion.baseline.some(row => !found.has(row.test_case_id))) throw new Error('Original test records are missing');
  const pending = expansion.additions.filter(row => !found.has(row.test_case_id));
  const activity = await activityCounts(connection);
  return { pending, existingExpanded: expansion.additions.length - pending.length, total: rows.length,
    public: publicCount, hidden: hiddenCount, activity, verified: pending.length === 0 && rows.length === 982 &&
      publicCount === 204 && hiddenCount === 778 };
}

export async function runExpandedCaseMigration(connection, expansion, { apply = false } = {}) {
  if (apply) await connection.beginTransaction();
  else {
    const [[{ version }]] = await connection.execute('SELECT VERSION() AS version');
    // TiDB does not implement READ ONLY transactions. This path only reads and always rolls back.
    if (version.includes('TiDB')) await connection.beginTransaction();
    else await connection.query('START TRANSACTION READ ONLY');
  }
  try {
    const before = await inspectExpandedCases(connection, expansion, { lock: apply });
    if (!apply) {
      await connection.rollback();
      return { ...before, pending: before.pending.length, mode: 'read-only check' };
    }
    for (const row of before.pending) await connection.execute(
      'INSERT INTO test_cases (test_case_id, problem_id, input_data, expected_output, is_sample, explanation) VALUES (?, ?, ?, ?, ?, ?)',
      [row.test_case_id, row.problem_id, row.input_data, row.expected_output, row.is_sample, row.explanation]);
    const after = await inspectExpandedCases(connection, expansion, { lock: true });
    if (!after.verified || JSON.stringify(before.activity) !== JSON.stringify(after.activity)) throw new Error('Post-apply verification failed');
    await connection.commit();
    return { ...after, pending: 0, inserted: before.pending.length, mode: 'applied' };
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

export async function main(args = process.argv.slice(2)) {
  if (args.length > 1 || (args[0] && !['--check', '--apply'].includes(args[0]))) throw new Error('Usage: node scripts/migrate-expanded-test-cases-v1.js [--check|--apply]');
  if (process.env.DB_NAME !== 'codebench_cpp') throw new Error('DB_NAME must be codebench_cpp');
  const expansion = await loadExpandedCases();
  const connection = await mysql.createConnection(databaseConnectionOptions(config.database));
  try {
    const result = await runExpandedCaseMigration(connection, expansion, { apply: args[0] === '--apply' });
    const { mode, pending, inserted = 0, existingExpanded, total, public: publicCount, hidden, activity, verified } = result;
    console.log(JSON.stringify({ mode, target: 'codebench_cpp', pending, inserted, existingExpanded, total,
      public: publicCount, hidden, activity, verified }));
  } finally { await connection.end(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
