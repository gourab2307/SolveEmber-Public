export const pageSize = 20;

export function filterProblems(problems, { search = '', difficulty = '', topic = '', status = '', hideSolved = false } = {}) {
  const term = search.trim().toLowerCase();
  return problems.filter(problem => {
    if (term && !String(problem.problem_id).includes(term) && !problem.title.toLowerCase().includes(term)) return false;
    if (difficulty && problem.difficulty !== difficulty) return false;
    if (topic && problem.topic !== topic) return false;
    if (hideSolved && problem.is_solved) return false;
    if (status === 'solved' && !problem.is_solved) return false;
    if (status === 'attempted' && (problem.is_solved || problem.user_attempts <= 0)) return false;
    if (status === 'unattempted' && (problem.is_solved || problem.user_attempts > 0)) return false;
    return true;
  });
}

export function dailyProblem(problems, date) {
  if (!problems.length) return null;
  const ordered = [...problems].sort((a,b) => a.problem_id - b.problem_id);
  let hash = 0;
  for (const char of date) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ordered[hash % ordered.length];
}
