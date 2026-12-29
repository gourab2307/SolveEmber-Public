const apiVersion = '2026-03-10';

export class GithubApiError extends Error {
  constructor(status, headers, rateLimited = false) {
    super('GitHub request failed');
    this.status = status;
    this.retryAfter = headers?.get?.('retry-after') ?? null;
    this.rateLimitReset = headers?.get?.('x-ratelimit-reset') ?? null;
    this.rateLimitRemaining = headers?.get?.('x-ratelimit-remaining') ?? null;
    this.rateLimited = rateLimited;
  }
}

export function createGithubClient(fetcher = fetch) {
  async function json(url, options = {}) {
    const response = await fetcher(url, { ...options, signal: AbortSignal.timeout(10000),
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': apiVersion, 'User-Agent': 'SolveEmber', ...options.headers } });
    if (!response.ok) {
      const body = typeof response.json === 'function' ? await response.json().catch(() => ({})) : {};
      const rateLimited = /rate limit|abuse detection/i.test(String(body.message ?? ''));
      throw new GithubApiError(response.status, response.headers, rateLimited);
    }
    return response.status === 204 ? null : response.json();
  }
  const auth = token => ({ Authorization: `Bearer ${token}` });
  return {
    async exchange({ clientId, clientSecret, callbackUrl, code, verifier }) {
      const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, redirect_uri: callbackUrl, code, code_verifier: verifier });
      const result = await json('https://github.com/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (result.error || !result.access_token) throw new GithubApiError(401);
      return result;
    },
    async refresh({ clientId, clientSecret, refreshToken }) {
      const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token', refresh_token: refreshToken });
      const result = await json('https://github.com/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (result.error || !result.access_token) throw new GithubApiError(401);
      return result;
    },
    identity: token => json('https://api.github.com/user', { headers: auth(token) }),
    async contributionCalendar(token, year = null) {
      const query = `query ContributionCalendar($from: DateTime, $to: DateTime) {
        viewer { id contributionsCollection(from: $from, to: $to) {
          contributionYears contributionCalendar { totalContributions weeks {
            contributionDays { date contributionCount contributionLevel }
          } }
        } }
      }`;
      const variables = year == null ? {} : {
        from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z`,
      };
      const result = await json('https://api.github.com/graphql', { method: 'POST', headers: { ...auth(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables }) });
      if (result.errors?.length) {
        const rateLimited = result.errors.some(error => /rate limit|abuse detection/i.test(String(error.message ?? '')));
        throw new GithubApiError(rateLimited ? 429 : 403, null, rateLimited);
      }
      if (!result.data?.viewer?.contributionsCollection?.contributionCalendar)
        throw new GithubApiError(403);
      return result.data.viewer;
    },
    async repositories(token) {
      const items = [];
      for (let page = 1; page <= 5; page++) {
        const result = await json(`https://api.github.com/user/installations?per_page=100&page=${page}`, { headers: auth(token) });
        const installations = result.installations ?? [];
        for (const installation of installations) {
          for (let repoPage = 1; repoPage <= 5; repoPage++) {
            const repos = await json(`https://api.github.com/user/installations/${installation.id}/repositories?per_page=100&page=${repoPage}`, { headers: auth(token) });
            for (const repo of repos.repositories ?? []) items.push({ id: repo.id, full_name: repo.full_name, installation_id: installation.id, private: repo.private, default_branch: repo.default_branch });
            if (items.length >= 500) return items;
            if ((repos.repositories ?? []).length < 100) break;
          }
        }
        if (installations.length < 100) break;
      }
      return items;
    },
    async inspect(token, repo) {
      const branch = encodeURIComponent(repo.default_branch || 'main');
      const tree = await json(`https://api.github.com/repos/${repo.full_name}/git/trees/${branch}?recursive=1`, { headers: auth(token) });
      const paths = (tree.tree ?? []).filter(item => item.type === 'blob').map(item => item.path);
      const folders = new Set(paths.filter(path => /^\d{1,5}-[a-z0-9-]+\/README\.md$/.test(path)).map(path => path.split('/')[0]));
      const solutions = paths.filter(path => /^\d{1,5}-[a-z0-9-]+\/[^/]+\.(?:cpp|cc|c|java|py|js|ts|go|rs|cs|kt|swift|rb)$/.test(path) && folders.has(path.split('/')[0]));
      return { compatible: !tree.truncated && solutions.length > 0, solution_count: solutions.length,
        has_stats: paths.includes('stats.json'), has_topic_index: paths.includes('README.md') };
    },
    listCommits: (token, repo, page) => json(`https://api.github.com/repos/${repo.full_name}/commits?per_page=100&page=${page}`, { headers: auth(token) }),
    listAuthoredCommits: (token, repo, page, login) => json(`https://api.github.com/repos/${repo.full_name}/commits?per_page=100&page=${page}&author=${encodeURIComponent(login)}`, { headers: auth(token) }),
    async commit(token, repo, sha) {
      const files = [];
      let details;
      for (let page = 1; page <= 30; page++) {
        const result = await json(`https://api.github.com/repos/${repo.full_name}/commits/${sha}?per_page=100&page=${page}`, { headers: auth(token) });
        details ??= result;
        files.push(...(result.files ?? []));
        if ((result.files ?? []).length < 100) return { ...details, files };
      }
      throw new Error('GitHub commit file list is too large');
    },
    async readFile(token, repo, path) {
      const encodedPath = path.split('/').map(encodeURIComponent).join('/');
      const branch = encodeURIComponent(repo.default_branch || 'main');
      try {
        const result = await json(`https://api.github.com/repos/${repo.full_name}/contents/${encodedPath}?ref=${branch}`, { headers: auth(token) });
        return result.encoding === 'base64' && typeof result.content === 'string'
          ? Buffer.from(result.content.replace(/\s/g, ''), 'base64').toString('utf8') : null;
      } catch (error) { if (error.status === 404) return null; throw error; }
    },
    async revoke({ clientId, clientSecret, token }) {
      return json(`https://api.github.com/applications/${encodeURIComponent(clientId)}/grant`, { method: 'DELETE',
        headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: token }) });
    },
    async revokeToken({ clientId, clientSecret, token }) {
      return json(`https://api.github.com/applications/${encodeURIComponent(clientId)}/token`, { method: 'DELETE',
        headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: token }) });
    },
  };
}

export const githubClient = createGithubClient();
