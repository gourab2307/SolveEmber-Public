import { api } from '../services/api.js';

let catalogPromise;
export function getNavigationCatalog() {
  if (!catalogPromise) catalogPromise = api.problems.list().then(response => response.data.slice().sort((a, b) => a.problem_id - b.problem_id))
    .catch(error => { catalogPromise = null; throw error; });
  return catalogPromise;
}
export function neighborProblem(problems, currentId, direction, random = Math.random) {
  const index = problems.findIndex(item => item.problem_id === currentId);
  if (index < 0) return null;
  if (direction === 'random') {
    if (problems.length < 2) return null;
    const offset = Math.min(problems.length - 2, Math.floor(random() * (problems.length - 1)));
    return problems[offset >= index ? offset + 1 : offset];
  }
  return problems[index + (direction === 'previous' ? -1 : 1)] ?? null;
}
