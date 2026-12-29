import { app } from './app.js';
import { config } from './config/env.js';
import { closePool, execute } from './config/database.js';
import { setCorrectedDataVerified, setOracleDataVerified } from './judge/driver-registry.js';
import { inspectCorrections } from '../scripts/migrate-problem-contracts-v1.js';
import { executionConfig } from './judge/execution-config.js';
import { assertProductionJudgeIntegrity } from './judge/production-integrity.js';
import { readFile } from 'node:fs/promises';

async function verifyPrivateCases(manifestName) {
  const manifest = JSON.parse(await readFile(new URL(`../../database/cpp_migration/migrations/${manifestName}`, import.meta.url)));
  return (await inspectCorrections({ execute }, manifest)).verified;
}

let correctedVerified = false;
if (process.env.CODEBENCH_CORRECTED_CASES_V1 === 'verified') {
  try {
    const verified = await verifyPrivateCases('05_problem_contract_corrections.json');
    correctedVerified = verified;
    setCorrectedDataVerified(verified);
    if (!verified) console.warn('Corrected problem drivers remain disabled: data migration is incomplete.');
  } catch {
    console.warn('Corrected problem drivers remain disabled: data verification failed.');
  }
}
let oracleVerified = false;
if (process.env.CODEBENCH_ORACLE_CASES_V1 === 'verified') {
  try {
    const verified = await verifyPrivateCases('06_oracle_cases.json');
    oracleVerified = verified;
    setOracleDataVerified(verified);
    if (!verified) console.warn('Oracle problem drivers remain disabled: data migration is incomplete.');
  } catch {
    console.warn('Oracle problem drivers remain disabled: data verification failed.');
  }
}

assertProductionJudgeIntegrity({ production: config.nodeEnv === 'production', executionEnabled: executionConfig.enabled,
  correctedVerified, oracleRequired: config.oracleExecutionEnabled, oracleVerified });

const server = app.listen(config.port, config.host, () => {
  console.log(`CodeBench API listening on ${config.host}:${config.port}`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; closing HTTP server`);
  server.close(async (error) => {
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
    try {
      await closePool();
    } catch (poolError) {
      console.error('Database pool shutdown failed:', poolError.code ?? 'unknown');
      process.exitCode = 1;
    }
  });
  setTimeout(() => {
    console.error('Shutdown timed out');
    process.exit(1);
  }, 10000).unref();
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
