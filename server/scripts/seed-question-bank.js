// Seed only the CodeBench question bank. --check performs no database connection.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dataDir = fileURLToPath(new URL('../../database/cpp_migration/data/', import.meta.url));
const names = ['problems', 'test_cases', 'patterns', 'concepts', 'concept_prerequisites', 'problem_patterns', 'problem_concepts'];

export async function loadSeedData() {
  const data = {};
  for (const name of names) {
    data[name] = JSON.parse(await readFile(path.join(dataDir, `${name}.json`), 'utf8'));
  }
  return data;
}

function unique(rows, key, label) {
  const seen = new Set();
  for (const row of rows) {
    const value = key(row);
    if (seen.has(value)) throw new Error(`Duplicate ${label}: ${value}`);
    seen.add(value);
  }
}

export function prepareSeedData(data) {
  for (const name of names) {
    if (!Array.isArray(data[name])) throw new Error(`Missing ${name} array`);
  }
  const { problems, test_cases: tests, patterns, concepts, concept_prerequisites: edges,
    problem_patterns: patternLinks, problem_concepts: conceptLinks } = data;
  if (problems.length !== 200 || tests.length !== 421 || patterns.length !== 50 || concepts.length !== 36 || edges.length !== 40) {
    throw new Error('Source data counts differ from the inspected bank');
  }
  unique(problems, row => row.problem_id, 'problem ID');
  unique(problems, row => row.slug, 'problem slug');
  unique(tests, row => row.test_case_id, 'test ID');
  unique(tests, row => JSON.stringify([row.problem_id, row.input_data, row.is_sample]), 'test input/sample pair');
  unique(patterns, row => row.pattern_id, 'pattern ID');
  unique(patterns, row => row.slug, 'pattern slug');
  unique(concepts, row => row.concept_id, 'concept ID');
  unique(concepts, row => row.slug, 'concept slug');
  unique(edges, row => row.prerequisite_id, 'edge ID');
  unique(edges, row => JSON.stringify([row.concept, row.prerequisite]), 'concept edge');
  unique(patternLinks, row => JSON.stringify([row.problem_id, row.pattern_slug]), 'problem-pattern link');
  unique(conceptLinks, row => JSON.stringify([row.problem_id, row.concept_slug]), 'problem-concept link');

  const problemIds = new Set(problems.map(row => row.problem_id));
  const patternIds = new Map(patterns.map(row => [row.slug, row.pattern_id]));
  const conceptIds = new Map(concepts.map(row => [row.slug, row.concept_id]));
  for (const row of problems) {
    if (!['Easy', 'Medium', 'Hard'].includes(row.difficulty) || !row.starter_code || !row.starter_code_cpp ||
        !row.starter_code_cpp.includes('TODO:')) throw new Error(`Invalid problem ${row.problem_id}`);
  }
  for (const row of tests) {
    if (!problemIds.has(row.problem_id) || typeof row.input_data !== 'string' ||
        typeof row.expected_output !== 'string' || typeof row.is_sample !== 'boolean') {
      throw new Error(`Invalid test ${row.test_case_id}`);
    }
  }
  for (const row of edges) {
    if (!conceptIds.has(row.concept) || !conceptIds.has(row.prerequisite) || row.concept === row.prerequisite) {
      throw new Error(`Invalid prerequisite ${row.prerequisite_id}`);
    }
  }
  for (const row of patternLinks) {
    if (!problemIds.has(row.problem_id) || !patternIds.has(row.pattern_slug)) throw new Error('Invalid pattern mapping');
  }
  for (const row of conceptLinks) {
    if (!problemIds.has(row.problem_id) || !conceptIds.has(row.concept_slug)) throw new Error('Invalid concept mapping');
  }
  for (const problemId of problemIds) {
    const problem = problems.find(row => row.problem_id === problemId);
    const problemTests = tests.filter(row => row.problem_id === problemId);
    if (!problemTests.some(row => row.is_sample) || !problemTests.some(row => !row.is_sample) ||
        !problemTests.some(row => row.is_sample && row.input_data === problem.sample_input && row.expected_output === problem.sample_output) ||
        !patternLinks.some(row => row.problem_id === problemId) ||
        !conceptLinks.some(row => row.problem_id === problemId)) throw new Error(`Incomplete problem ${problemId}`);
  }

  return {
    ...data,
    resolvedEdges: edges.map(row => ({ prerequisite_id: row.prerequisite_id,
      concept_id: conceptIds.get(row.concept), prerequisite_concept_id: conceptIds.get(row.prerequisite),
      relationship_strength: row.strength ?? 'direct' })),
    resolvedPatternLinks: patternLinks.map(row => ({ problem_id: row.problem_id, pattern_id: patternIds.get(row.pattern_slug) })),
    resolvedConceptLinks: conceptLinks.map(row => ({ problem_id: row.problem_id, concept_id: conceptIds.get(row.concept_slug) })),
  };
}

const specs = [
  ['problems', 'problems', ['problem_id'], ['slug'], ['problem_id', 'title', 'slug', 'description', 'difficulty', 'topic', 'constraints_text', 'sample_input', 'sample_output', 'starter_code', 'starter_code_cpp', 'created_at']],
  ['test_cases', 'test_cases', ['test_case_id'], [], ['test_case_id', 'problem_id', 'input_data', 'expected_output', 'is_sample', 'explanation']],
  ['patterns', 'patterns', ['pattern_id'], ['slug'], ['pattern_id', 'name', 'slug', 'category', 'description', 'learning_guidance']],
  ['concepts', 'concepts', ['concept_id'], ['slug'], ['concept_id', 'name', 'slug', 'category', 'description']],
  ['concept_prerequisites', 'resolvedEdges', ['prerequisite_id'], [], ['prerequisite_id', 'concept_id', 'prerequisite_concept_id', 'relationship_strength']],
  ['problem_patterns', 'resolvedPatternLinks', ['problem_id', 'pattern_id'], [], ['problem_id', 'pattern_id']],
  ['problem_concepts', 'resolvedConceptLinks', ['problem_id', 'concept_id'], [], ['problem_id', 'concept_id']],
];

function comparable(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return Number(value);
  return value;
}

async function insertOrVerify(connection, table, row, keys, uniqueColumns, columns) {
  const where = keys.map(column => `\`${column}\` = ?`).join(' AND ');
  const [byId] = await connection.execute(`SELECT * FROM \`${table}\` WHERE ${where} FOR UPDATE`, keys.map(key => row[key]));
  if (byId.length) {
    for (const column of columns) {
      if (row[column] !== undefined && String(comparable(byId[0][column])) !== String(comparable(row[column]))) {
        throw new Error(`Conflict in ${table} at ${keys.map(key => row[key]).join('/')}: ${column}`);
      }
    }
    return 'existing';
  }
  if (uniqueColumns.length) {
    const [byUnique] = await connection.execute(`SELECT * FROM \`${table}\` WHERE ${uniqueColumns.map(c => `\`${c}\` = ?`).join(' AND ')} FOR UPDATE`, uniqueColumns.map(c => row[c]));
    if (byUnique.length) throw new Error(`Conflicting unique record in ${table}: ${uniqueColumns.map(c => row[c]).join('/')}`);
  }
  // Test case content has no schema-level unique key; detect a matching input/sample pair explicitly.
  if (table === 'test_cases') {
    const [sameInput] = await connection.execute('SELECT * FROM test_cases WHERE problem_id = ? AND input_data = ? AND is_sample = ? FOR UPDATE',
      [row.problem_id, row.input_data, Number(row.is_sample)]);
    if (sameInput.length) throw new Error(`Conflicting test case for problem ${row.problem_id}`);
  }
  const used = columns.filter(column => row[column] !== undefined);
  await connection.execute(`INSERT INTO \`${table}\` (${used.map(c => `\`${c}\``).join(', ')}) VALUES (${used.map(() => '?').join(', ')})`,
    used.map(column => row[column] ?? null));
  return 'inserted';
}

async function verifyTarget(connection) {
  const [[{ database }]] = await connection.query('SELECT DATABASE() AS `database`');
  if (database !== 'codebench_cpp') throw new Error('Refusing to seed a database other than codebench_cpp');
  const [tables] = await connection.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'", [database]);
  const expected = new Set(['users', 'problems', 'test_cases', 'submissions', 'submission_results', 'user_progress', 'submission_audit', 'patterns', 'problem_patterns', 'concepts', 'concept_prerequisites', 'problem_concepts', 'user_concept_mastery']);
  if (tables.length !== 13 || tables.some(row => !expected.has(row.TABLE_NAME ?? row.table_name))) throw new Error('Unexpected target schema tables');
  const [tableDetails] = await connection.execute("SELECT ENGINE AS storage_engine, TABLE_COLLATION AS table_collation FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'", [database]);
  if (tableDetails.some(row => row.storage_engine !== 'InnoDB' || row.table_collation !== 'utf8mb4_0900_ai_ci')) {
    throw new Error('Target schema engine or collation differs from the C++ migration schema');
  }
  const [[{ primary_count, foreign_count }]] = await connection.execute(
    "SELECT SUM(constraint_type = 'PRIMARY KEY') AS primary_count, SUM(constraint_type = 'FOREIGN KEY') AS foreign_count FROM information_schema.table_constraints WHERE table_schema = ?",
    [database]);
  if (Number(primary_count) !== 13 || Number(foreign_count) !== 15) throw new Error('Target schema key constraints differ from the C++ migration schema');
  const [columns] = await connection.execute('SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = ?', [database]);
  const available = new Set(columns.map(row => `${row.TABLE_NAME ?? row.table_name}.${row.COLUMN_NAME ?? row.column_name}`));
  for (const [table, , , , fields] of specs) {
    for (const field of fields) {
      if (!available.has(`${table}.${field}`)) throw new Error(`Missing schema column ${table}.${field}`);
    }
  }
}

export async function seedQuestionBank(prepared, connection) {
  await verifyTarget(connection);
  const counts = {};
  await connection.beginTransaction();
  try {
    for (const [table, source, keys, uniqueColumns, fields] of specs) {
      counts[table] = { inserted: 0, existing: 0 };
      for (const row of prepared[source]) {
        const result = await insertOrVerify(connection, table, row, keys, uniqueColumns, fields);
        counts[table][result] += 1;
      }
    }
    await connection.commit();
    return counts;
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  if (!['--check', '--apply'].includes(mode)) {
    console.error('Usage: node scripts/seed-question-bank.js --check|--apply');
    process.exitCode = 2;
  } else {
    try {
      const prepared = prepareSeedData(await loadSeedData());
      if (mode === '--check') {
        console.log(`Offline data preparation passed: ${prepared.problems.length} problems, ${prepared.test_cases.length} tests, ${prepared.resolvedPatternLinks.length} pattern links, ${prepared.resolvedConceptLinks.length} concept links.`);
      } else {
        await import('dotenv/config');
        if (process.env.DB_NAME !== 'codebench_cpp') throw new Error('DB_NAME must be exactly codebench_cpp');
        const { default: mysql } = await import('mysql2/promise');
        const { config } = await import('../src/config/env.js');
        const { databaseConnectionOptions } = await import('../src/config/database.js');
        const connection = await mysql.createConnection({ ...databaseConnectionOptions(config.database), dateStrings: true });
        try {
          console.log(await seedQuestionBank(prepared, connection));
        } finally {
          await connection.end();
        }
      }
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
