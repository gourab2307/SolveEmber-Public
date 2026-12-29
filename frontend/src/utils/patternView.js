export const patternState = pattern => {
  const total = Number(pattern.total_questions) || 0;
  const solved = Number(pattern.solved_count) || 0;
  const attempted = Number(pattern.attempted_count) || 0;
  return total > 0 && solved >= total ? 'Completed' : solved > 0 || attempted > 0 ? 'In progress' : 'Not started';
};
export const patternPercent = pattern => {
  const total = Number(pattern.total_questions) || 0;
  return total ? Math.min(100, Math.round((Number(pattern.solved_count) || 0) / total * 1000) / 10) : 0;
};
export const filterPatterns = (patterns, { search = '', category = '', progress = 'All' }) => patterns.filter(pattern =>
  (!search || pattern.name.toLowerCase().includes(search.trim().toLowerCase())) &&
  (!category || pattern.category === category) &&
  (progress === 'All' || patternState(pattern) === progress));
