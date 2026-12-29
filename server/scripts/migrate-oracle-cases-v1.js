// Guarded, opt-in addition of oracle test cases. No writes without --apply.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { config } from '../src/config/env.js';
import { databaseConnectionOptions } from '../src/config/database.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { inspectCorrections } from './migrate-problem-contracts-v1.js';

export async function main(args = process.argv.slice(2)) {
  if (args.length > 1 || (args[0] && !['--check', '--apply'].includes(args[0]))) throw new Error('Usage: node scripts/migrate-oracle-cases-v1.js [--check|--apply]');
  const apply = args[0] === '--apply';
  if (process.env.DB_NAME !== 'codebench_cpp') throw new Error('DB_NAME must be codebench_cpp');
  const manifest = JSON.parse(await readFile(new URL('../../database/cpp_migration/migrations/06_oracle_cases.json', import.meta.url), 'utf8'));
  if (manifest.version !== '07h9-v1' || manifest.updates.length !== 4 || manifest.updates.some(item => JSON.stringify(item.before) !== JSON.stringify(item.after)) || manifest.problem_updates.length || manifest.insertions.length !== 6) throw new Error('Unexpected oracle migration manifest');
  const connection = await mysql.createConnection(databaseConnectionOptions(config.database));
  try {
    if (apply) await connection.beginTransaction();
    try {
      const result = await inspectCorrections(connection, manifest, { apply });
      if (apply) {
        const verified = await inspectCorrections(connection, manifest);
        if (!verified.verified) throw new Error('Post-apply verification failed');
        await connection.commit();
      }
      console.log(JSON.stringify({ mode: apply ? 'applied' : 'read-only check', target: manifest.target_database,
        casesToInsert: result.insertions.length, alreadyCorrect: result.alreadyCorrect, verified: result.verified }));
    } catch (error) { if (apply) await connection.rollback(); throw error; }
  } finally { await connection.end(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
