const solutionPath = /^(\d{1,5})-([a-z0-9-]+)\/[^/]+\.(cpp|cc|c|java|py|js|ts|go|rs|cs|kt|swift|rb)$/i;
const language = { cpp: 'C++', cc: 'C++', c: 'C', java: 'Java', py: 'Python', js: 'JavaScript',
  ts: 'TypeScript', go: 'Go', rs: 'Rust', cs: 'C#', kt: 'Kotlin', swift: 'Swift', rb: 'Ruby' };
const titleCase = slug => slug.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
const decode = value => value.replace(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number)))
  .replace(/&(?:amp|quot|apos|lt|gt|nbsp);/g, entity => ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' })[entity]);

export function solutionFromPath(path) {
  const match = solutionPath.exec(path ?? '');
  if (!match) return null;
  return { external_problem_id: Number(match[1]), slug: match[2].toLowerCase(),
    folder: path.split('/')[0], language: language[match[3].toLowerCase()] };
}

export function isSolutionCommit(message) {
  const first = String(message ?? '').split('\n')[0];
  return /-\s*LeetHub\s*$/i.test(first) && !/^(?:create|update)\s+readme|^updated\s+stats/i.test(first);
}

export function performanceFromMessage(message) {
  const first = String(message ?? '').split('\n')[0];
  const runtime = /\bTime:\s*([\d.]+)\s*ms\b/i.exec(first);
  const memory = /\bSpace:\s*([\d.]+)\s*MB\b/i.exec(first);
  return { runtime_ms: runtime && Number.isFinite(Number(runtime[1])) ? Number(runtime[1]) : null,
    memory_mb: memory && Number.isFinite(Number(memory[1])) ? Number(memory[1]) : null };
}

export function readmeMetadata(contents, fallbackSlug) {
  const html = String(contents ?? '');
  const heading = /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(html)?.[1] ?? '';
  const withoutTags = decode(heading.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  const title = withoutTags.replace(/^\d+\.\s*/, '').trim() || titleCase(fallbackSlug);
  const difficulty = /<h3[^>]*>\s*(Easy|Medium|Hard)\s*<\/h3>/i.exec(html)?.[1] ?? null;
  return { title: title.slice(0, 255), difficulty: difficulty ? titleCase(difficulty.toLowerCase()) : null };
}

export function topicsFromRootReadme(contents) {
  const topics = new Map();
  let topic = null;
  for (const line of String(contents ?? '').split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) { topic = heading[1].trim(); continue; }
    if (!topic || topic === 'LeetCode Topics') continue;
    for (const match of line.matchAll(/\[(\d{1,5}-[a-z0-9-]+)\]/gi)) {
      const folder = match[1].toLowerCase();
      if (!topics.has(folder)) topics.set(folder, new Set());
      topics.get(folder).add(topic);
    }
  }
  return new Map([...topics].map(([folder, values]) => [folder, [...values].sort()]));
}

export function solutionEvents(commit) {
  if (!isSolutionCommit(commit?.commit?.message)) return [];
  const sha = commit.sha;
  if (!/^[a-f0-9]{40}$/i.test(sha ?? '')) return [];
  const stamp = commit.commit?.author?.date ?? commit.commit?.committer?.date;
  const epoch = Date.parse(stamp);
  if (!Number.isFinite(epoch)) return [];
  const performance = performanceFromMessage(commit.commit.message);
  const found = new Map();
  for (const file of commit.files ?? []) {
    if (file.status === 'removed') continue;
    const problem = solutionFromPath(file.filename);
    if (problem && !found.has(problem.external_problem_id)) found.set(problem.external_problem_id, {
      ...problem, ...performance, commit_sha: sha, original_activity_at: new Date(epoch).toISOString(),
      original_activity_epoch: Math.floor(epoch / 1000) });
  }
  return [...found.values()];
}
