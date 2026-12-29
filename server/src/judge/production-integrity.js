export function assertProductionJudgeIntegrity({ production, executionEnabled, correctedVerified, oracleRequired, oracleVerified }) {
  if (!production || !executionEnabled) return;
  if (!correctedVerified || (oracleRequired && !oracleVerified)) {
    throw new Error('Production execution requires verified private judge manifests');
  }
}
