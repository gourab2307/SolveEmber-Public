// Process-local counters only. No source, input, token, credentials or case IDs are retained.
export function createProviderUsageCounters() {
  const totals = { submission_create_attempts: 0, submission_jobs_created: 0, polling_requests: 0 };
  return {
    increment(name) { if (Object.hasOwn(totals, name)) totals[name] += 1; },
    snapshot() { return { ...totals }; },
  };
}
export const providerUsage = createProviderUsageCounters();
