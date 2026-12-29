// Versioned, guarded correction of five problem contracts. No writes without --apply.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { config } from '../src/config/env.js';
import { databaseConnectionOptions } from '../src/config/database.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const manifestPath = new URL('../../database/cpp_migration/migrations/05_problem_contract_corrections.json', import.meta.url);
const testFields = ['problem_id', 'input_data', 'expected_output', 'is_sample', 'explanation'];
const problemFields = ['sample_input', 'sample_output'];
const comparable = value => typeof value === 'boolean' ? Number(value) : value ?? '';
const same = (actual, expected, fields) => fields.every(field => String(comparable(actual[field])) === String(comparable(expected[field])));

export async function inspectCorrections(connection, manifest, { apply = false } = {}) {
  const [[{ database }]] = await connection.execute('SELECT DATABASE() AS `database`');
  if (database !== 'codebench_cpp' || manifest.target_database !== 'codebench_cpp') throw new Error('Target must be codebench_cpp');
  const suffix = apply ? ' FOR UPDATE' : '';
  const plan = { updates: [], insertions: [], problemUpdates: [], alreadyCorrect: 0 };
  for (const item of manifest.updates) {
    const [rows] = await connection.execute(`SELECT problem_id, input_data, expected_output, is_sample, explanation FROM test_cases WHERE test_case_id = ?${suffix}`, [item.before.test_case_id]);
    if (rows.length !== 1) throw new Error(`Missing original test ${item.before.test_case_id}`);
    if (same(rows[0], item.after, testFields)) plan.alreadyCorrect++;
    else if (same(rows[0], item.before, testFields)) plan.updates.push(item);
    else throw new Error(`Unexpected content in test ${item.before.test_case_id}`);
  }
  for (const item of manifest.problem_updates) {
    const [rows] = await connection.execute(`SELECT sample_input, sample_output FROM problems WHERE problem_id = ?${suffix}`, [item.before.problem_id]);
    if (rows.length !== 1) throw new Error(`Missing problem ${item.before.problem_id}`);
    if (same(rows[0], item.after, problemFields)) plan.alreadyCorrect++;
    else if (same(rows[0], item.before, problemFields)) plan.problemUpdates.push(item);
    else throw new Error(`Unexpected sample fields in problem ${item.before.problem_id}`);
  }
  for (const item of manifest.insertions) {
    const [rows] = await connection.execute(`SELECT problem_id, input_data, expected_output, is_sample, explanation FROM test_cases WHERE test_case_id = ?${suffix}`, [item.test_case_id]);
    if (rows.length) {
      if (!same(rows[0], item, testFields)) throw new Error(`Conflicting inserted test ID ${item.test_case_id}`);
      plan.alreadyCorrect++; continue;
    }
    const [duplicates] = await connection.execute(`SELECT test_case_id FROM test_cases WHERE problem_id = ? AND input_data = ? AND is_sample = ?${suffix}`,
      [item.problem_id, item.input_data, Number(item.is_sample)]);
    if (duplicates.length) throw new Error(`Conflicting test content for problem ${item.problem_id}`);
    plan.insertions.push(item);
  }
  if (!apply) return { ...plan, verified: !plan.updates.length && !plan.insertions.length && !plan.problemUpdates.length };
  for (const { after } of plan.updates) await connection.execute(
    'UPDATE test_cases SET input_data = ?, expected_output = ? WHERE test_case_id = ?',
    [after.input_data, after.expected_output, after.test_case_id]);
  for (const { after } of plan.problemUpdates) await connection.execute(
    'UPDATE problems SET sample_input = ?, sample_output = ? WHERE problem_id = ?',
    [after.sample_input, after.sample_output, after.problem_id]);
  for (const item of plan.insertions) await connection.execute(
    'INSERT INTO test_cases (test_case_id, problem_id, input_data, expected_output, is_sample, explanation) VALUES (?, ?, ?, ?, ?, ?)',
    [item.test_case_id, item.problem_id, item.input_data, item.expected_output, Number(item.is_sample), item.explanation]);
  return { ...plan, verified: true };
}

export async function main(args = process.argv.slice(2)) {
  if (args.length > 1 || (args[0] && !['--check', '--apply'].includes(args[0]))) throw new Error('Usage: node scripts/migrate-problem-contracts-v1.js [--check|--apply]');
  const apply = args[0] === '--apply';
  if (process.env.DB_NAME !== 'codebench_cpp') throw new Error('DB_NAME must be codebench_cpp');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (manifest.version !== '07h8-v1') throw new Error('Unexpected migration version');
  const connection = await mysql.createConnection(databaseConnectionOptions(config.database));
  try {
    if (apply) await connection.beginTransaction();
    try {
      const result = await inspectCorrections(connection, manifest, { apply });
      if (apply) {
        const verified = await inspectCorrections(connection, manifest);
        if (!verified.verified) throw new Error('Post-apply verification failed');
      }
      if (apply) await connection.commit();
      console.log(JSON.stringify({ mode: apply ? 'applied' : 'read-only check', target: manifest.target_database,
        testsToUpdate: result.updates.length, testsToInsert: result.insertions.length,
        problemsToUpdate: result.problemUpdates.length, alreadyCorrect: result.alreadyCorrect, verified: result.verified }));
    } catch (error) { if (apply) await connection.rollback(); throw error; }
  } finally { await connection.end(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
