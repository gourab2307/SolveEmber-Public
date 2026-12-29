export class JudgeConfigError extends Error { constructor(message) { super(message); this.name = 'JudgeConfigError'; } }
function number(value, fallback, min, max, name) { const parsed = Number(value ?? fallback); if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new JudgeConfigError(`Invalid ${name}`); return parsed; }
function positiveInteger(value, fallback, name) { const parsed = Number(value ?? fallback); if (!Number.isSafeInteger(parsed) || parsed < 1) throw new JudgeConfigError(`Invalid ${name}`); return parsed; }
export function readExecutionConfig(env = process.env) {
  if (env.JUDGE0_ENABLED !== 'true') return { enabled: false };
  const provider = env.JUDGE0_PROVIDER;
  if (!['rapidapi', 'self-hosted', 'preview', 'onlinecompiler'].includes(provider)) throw new JudgeConfigError('JUDGE0_PROVIDER must be rapidapi, self-hosted, preview or onlinecompiler');
  let baseUrl;
  try { baseUrl = new URL(env.JUDGE0_BASE_URL); } catch { throw new JudgeConfigError('JUDGE0_BASE_URL is required'); }
  if (!['https:', 'http:'].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash || (provider !== 'onlinecompiler' && baseUrl.pathname !== '/') || (baseUrl.protocol !== 'https:' && !['localhost', '127.0.0.1', '::1'].includes(baseUrl.hostname))) throw new JudgeConfigError('Invalid Judge0 base URL');
  if (provider === 'preview' && (env.NODE_ENV === 'production' || baseUrl.origin !== 'https://ce.judge0.com')) throw new JudgeConfigError('Preview is development-only and must use https://ce.judge0.com');
  if (provider === 'onlinecompiler' && (baseUrl.origin !== 'https://api.onlinecompiler.io' || baseUrl.pathname !== '/api/judge0')) throw new JudgeConfigError('OnlineCompiler must use its official HTTPS Judge0 endpoint');
  if (provider === 'onlinecompiler' && !env.JUDGE0_AUTH_TOKEN?.trim()) throw new JudgeConfigError('JUDGE0_AUTH_TOKEN is required for OnlineCompiler');
  if (provider === 'rapidapi' && (!env.JUDGE0_API_KEY || !env.JUDGE0_API_HOST || baseUrl.protocol !== 'https:' || baseUrl.hostname !== env.JUDGE0_API_HOST)) throw new JudgeConfigError('RapidAPI host and key are required');
  const configuredLanguageId = env.JUDGE0_CPP_LANGUAGE_ID ? number(env.JUDGE0_CPP_LANGUAGE_ID, undefined, 1, 10000, 'JUDGE0_CPP_LANGUAGE_ID') : null;
  if (configuredLanguageId !== null && !Number.isInteger(configuredLanguageId)) throw new JudgeConfigError('Invalid JUDGE0_CPP_LANGUAGE_ID');
  const maxPolls = number(env.JUDGE0_MAX_POLLS, 12, 1, 30, 'JUDGE0_MAX_POLLS');
  if (!Number.isInteger(maxPolls)) throw new JudgeConfigError('Invalid JUDGE0_MAX_POLLS');
  return {
    enabled: true, provider, baseUrl: provider === 'onlinecompiler' ? baseUrl.origin + baseUrl.pathname : baseUrl.origin, apiKey: provider === 'rapidapi' ? env.JUDGE0_API_KEY : '', apiHost: provider === 'rapidapi' ? env.JUDGE0_API_HOST : '', authToken: provider === 'preview' || provider === 'rapidapi' ? '' : env.JUDGE0_AUTH_TOKEN || '',
    languageId: configuredLanguageId,
    cpuTimeLimit: number(env.JUDGE0_CPU_TIME_LIMIT, 2, 0.1, 10, 'JUDGE0_CPU_TIME_LIMIT'),
    wallTimeLimit: number(env.JUDGE0_WALL_TIME_LIMIT, 5, 0.1, 30, 'JUDGE0_WALL_TIME_LIMIT'),
    memoryLimit: number(env.JUDGE0_MEMORY_LIMIT, 131072, 16384, 524288, 'JUDGE0_MEMORY_LIMIT'),
    requestTimeoutMs: number(env.JUDGE0_REQUEST_TIMEOUT_MS, 8000, 500, 30000, 'JUDGE0_REQUEST_TIMEOUT_MS'),
    maxPolls,
    maxSourceBytes: 65536, maxInputBytes: 16384, maxOutputBytes: 65536,
    maxConcurrent: positiveInteger(env.JUDGE0_MAX_CONCURRENT_JOBS, 3, 'JUDGE0_MAX_CONCURRENT_JOBS'),
    quota: {
      monthlyGlobal: positiveInteger(env.JUDGE0_QUOTA_MONTHLY_GLOBAL_JOBS, 90000, 'JUDGE0_QUOTA_MONTHLY_GLOBAL_JOBS'),
      dailyGlobal: positiveInteger(env.JUDGE0_QUOTA_DAILY_GLOBAL_JOBS, 3000, 'JUDGE0_QUOTA_DAILY_GLOBAL_JOBS'),
      dailyUser: positiveInteger(env.JUDGE0_QUOTA_DAILY_USER_JOBS, 150, 'JUDGE0_QUOTA_DAILY_USER_JOBS'),
      minuteGlobal: positiveInteger(env.JUDGE0_QUOTA_MINUTE_GLOBAL_JOBS, 50, 'JUDGE0_QUOTA_MINUTE_GLOBAL_JOBS'),
    },
  };
}
export const executionConfig = readExecutionConfig();
