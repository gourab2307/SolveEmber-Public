import test from 'node:test';
import assert from 'node:assert/strict';
import { assertProductionJudgeIntegrity } from '../src/judge/production-integrity.js';

const verified = { production: true, executionEnabled: true, correctedVerified: true, oracleRequired: false, oracleVerified: false };
test('public production judge fails closed without verified private manifests', () => {
  assert.throws(() => assertProductionJudgeIntegrity({ ...verified, correctedVerified: false }), /private judge manifests/);
  assert.throws(() => assertProductionJudgeIntegrity({ ...verified, oracleRequired: true }), /private judge manifests/);
  assert.doesNotThrow(() => assertProductionJudgeIntegrity(verified));
  assert.doesNotThrow(() => assertProductionJudgeIntegrity({ ...verified, executionEnabled: false, correctedVerified: false }));
});
