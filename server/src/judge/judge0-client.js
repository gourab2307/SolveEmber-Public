import { providerUsage } from './provider-usage.js';
export class JudgeProviderError extends Error { constructor(code, message, httpStatus = null, retryAfter = null) { super(message); this.name = 'JudgeProviderError'; this.code = code; this.httpStatus = httpStatus; this.retryAfter = retryAfter; } }
const encode = text => Buffer.from(text, 'utf8').toString('base64');
function decode(value, maxBytes) {
  if (value == null) return null;
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.replace(/\s/g, ''))) throw new JudgeProviderError('malformed', 'Malformed provider output');
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length > maxBytes) throw new JudgeProviderError('output_limit', 'Provider output exceeded limit');
  return bytes.toString('utf8');
}
export function createJudge0Client(settings, request = fetch, usage = providerUsage) {
  if (!settings.enabled) throw new JudgeProviderError('disabled', 'Execution is disabled');
  const headers = { Accept: 'application/json', ...(settings.provider === 'rapidapi' ? { 'X-RapidAPI-Key': settings.apiKey, 'X-RapidAPI-Host': settings.apiHost } : {}), ...(settings.provider !== 'preview' && settings.authToken ? { 'X-Auth-Token': settings.authToken } : {}) };
  async function call(path, method = 'GET', body) {
    let response;
    try { response = await request(settings.baseUrl + path, { method, headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(settings.requestTimeoutMs) }); }
    catch { throw new JudgeProviderError('unavailable', 'Judge0 is unavailable'); }
    if (response.status === 401 || response.status === 403) throw new JudgeProviderError('credentials', 'Judge0 credentials were rejected', response.status);
    if (response.status === 429) throw new JudgeProviderError('rate_limit', 'Judge0 rate limit reached', response.status, response.headers?.get?.('retry-after') ?? null);
    if (response.status === 400 || response.status === 422) throw new JudgeProviderError('invalid_request', 'Judge0 rejected the request', response.status);
    if (!response.ok) throw new JudgeProviderError('unavailable', 'Judge0 request failed', response.status, response.headers?.get?.('retry-after') ?? null);
    const length = Number(response.headers?.get?.('content-length'));
    if (Number.isFinite(length) && length > settings.maxOutputBytes * 5) throw new JudgeProviderError('output_limit', 'Provider response exceeded limit');
    let text;
    try { text = await response.text(); } catch { throw new JudgeProviderError('unavailable', 'Judge0 response failed'); }
    if (Buffer.byteLength(text) > settings.maxOutputBytes * 5) throw new JudgeProviderError('output_limit', 'Provider response exceeded limit');
    try { return JSON.parse(text); } catch { throw new JudgeProviderError('malformed', 'Malformed Judge0 response'); }
  }
  return {
    async languages() { const rows = await call('/languages'); if (!Array.isArray(rows) || !rows.every(item => Number.isInteger(item.id) && typeof item.name === 'string')) throw new JudgeProviderError('malformed', 'Malformed language list'); return rows; },
    async cppLanguage() {
      const languages = await this.languages();
      const cpp = languages.filter(item =>
        (/^(?:C\+\+|GNU C\+\+|Clang C\+\+)/i.test(item.name) && /17|20|23|GCC 9|GCC 10|GCC 11|GCC 12|GCC 13|GCC 14|Clang 1[0-9]/i.test(item.name)) ||
        (settings.provider === 'onlinecompiler' && item.id === 105 && /^C\+\+ \(GCC 15\)/i.test(item.name)));
      const chosen = settings.languageId ? cpp.find(item => item.id === settings.languageId) : settings.provider === 'onlinecompiler' ? cpp.find(item => item.id === 105) : cpp.find(item => /17/.test(item.name));
      if (!chosen) throw new JudgeProviderError('language', 'A verified C++17 compiler is unavailable; configure its language ID');
      return chosen;
    },
    async createSubmission({ source, input, languageId }) {
      usage.increment('submission_create_attempts');
      const result = await call('/submissions?base64_encoded=true&wait=false', 'POST', {
        source_code: encode(source), stdin: encode(input), language_id: languageId,
        cpu_time_limit: settings.cpuTimeLimit, wall_time_limit: settings.wallTimeLimit, memory_limit: settings.memoryLimit,
        ...(settings.provider === 'onlinecompiler' ? {} : { compiler_options: '-std=c++17', enable_network: false, number_of_runs: 1 }),
      });
      if (typeof result?.token !== 'string' || !/^[a-zA-Z0-9-]{10,100}$/.test(result.token)) throw new JudgeProviderError('malformed', 'Judge0 did not return a valid token');
      usage.increment('submission_jobs_created');
      return result.token;
    },
    async getSubmission(token) {
      if (typeof token !== 'string' || !/^[a-zA-Z0-9-]{10,100}$/.test(token)) throw new JudgeProviderError('malformed', 'Invalid submission token');
      usage.increment('polling_requests');
      const result = await call(`/submissions/${token}?base64_encoded=true&fields=stdout,stderr,compile_output,message,status,time,memory`);
      if (!Number.isInteger(result?.status?.id)) throw new JudgeProviderError('malformed', 'Malformed submission status');
      const fields = Object.fromEntries(['stdout', 'stderr', 'compile_output', 'message'].map(key => [key, decode(result[key], settings.maxOutputBytes)]));
      return { statusId: result.status.id, description: result.status.description ?? '', ...fields,
        time: result.time == null ? null : Number(result.time), memory: result.memory == null ? null : Number(result.memory) };
    },
  };
}
