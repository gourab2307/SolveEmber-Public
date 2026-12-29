import { execute } from '../config/database.js';

const completed = "'Accepted','Wrong Answer','Compilation Error','Runtime Error','Time Limit Exceeded','Memory Limit Exceeded'";
const number = value => Number(value ?? 0);
const percent = (part, total) => total ? Math.round(part / total * 100) : 0;
const rank = { Easy: 0, Medium: 1, Hard: 2 };

// The original Python rule, evaluated from current completed submissions rather than persisted counters.
export function assessConcept(submissions) {
  const attempted = new Set(submissions.map(row => row.problem_id));
  const solved = new Set(submissions.filter(row => row.status === 'Accepted').map(row => row.problem_id));
  const total = submissions.length;
  const accepted = submissions.filter(row => row.status === 'Accepted').length;
  const rate = total ? accepted / total : 0;
  const status = total === 0 ? 'insufficient_data' : solved.size === 0 || rate < 0.5 ? 'needs_practice' : 'mastered';
  const score = total === 0 ? null : status === 'needs_practice' ? Math.round(rate * 400) / 10 : Math.min(100, Math.round((50 + rate * 50) * 10) / 10);
  return { questions_attempted: attempted.size, questions_solved: solved.size, total_submissions: total,
    accepted_submissions: accepted, success_rate: Math.round(rate * 100) / 100, mastery_score: score, status };
}

export function prerequisiteOrder(targetId, edges, nodes) {
  const byId = new Map(nodes.map(node => [node.concept_id, node]));
  const upstream = new Map();
  for (const edge of edges) {
    if (!upstream.has(edge.target_id)) upstream.set(edge.target_id, []);
    upstream.get(edge.target_id).push(edge.source_id);
  }
  const visiting = new Set([targetId]);
  const visited = new Set();
  const order = [];
  function walk(id) {
    for (const sourceId of upstream.get(id) ?? []) {
      if (sourceId === targetId || visiting.has(sourceId) || visited.has(sourceId) || !byId.has(sourceId)) continue;
      visiting.add(sourceId);
      walk(sourceId);
      visiting.delete(sourceId);
      visited.add(sourceId);
      order.push(byId.get(sourceId));
    }
  }
  walk(targetId);
  return order;
}

export function createDetectiveService(query = execute) {
  const rows = async (sql, params = []) => (await query(sql, params))[0];
  async function load(userId) {
    const [concepts, edges, mappings] = await Promise.all([
      rows('SELECT concept_id, name, slug, category, description FROM concepts ORDER BY concept_id'),
      rows(`SELECT cp.prerequisite_id, cp.relationship_strength, cp.prerequisite_concept_id AS source_id, cp.concept_id AS target_id,
        source.slug AS source_slug, source.name AS source_name, target.slug AS target_slug, target.name AS target_name
        FROM concept_prerequisites cp JOIN concepts source ON source.concept_id = cp.prerequisite_concept_id
        JOIN concepts target ON target.concept_id = cp.concept_id ORDER BY cp.prerequisite_id`),
      rows('SELECT pc.concept_id, p.problem_id, p.slug, p.title, p.difficulty, p.topic FROM problem_concepts pc JOIN problems p ON p.problem_id = pc.problem_id ORDER BY pc.concept_id, p.problem_id'),
    ]);
    const submissions = userId ? await rows(`SELECT pc.concept_id, s.problem_id, s.status FROM problem_concepts pc JOIN submissions s ON s.problem_id = pc.problem_id WHERE s.user_id = ? AND s.status IN (${completed})`, [userId]) : [];
    const completedCount = userId ? number((await rows(`SELECT COUNT(*) AS total FROM submissions WHERE user_id = ? AND status IN (${completed})`, [userId]))[0]?.total) : 0;
    const byConcept = new Map();
    for (const row of submissions) {
      if (!byConcept.has(row.concept_id)) byConcept.set(row.concept_id, []);
      byConcept.get(row.concept_id).push(row);
    }
    const problemByConcept = new Map();
    for (const row of mappings) {
      if (!problemByConcept.has(row.concept_id)) problemByConcept.set(row.concept_id, []);
      problemByConcept.get(row.concept_id).push(row);
    }
    const nodes = concepts.map(concept => ({ ...concept, ...assessConcept(byConcept.get(concept.concept_id) ?? []),
      total_mapped_problems: problemByConcept.get(concept.concept_id)?.length ?? 0 }));
    return { nodes, edges, problemByConcept, byConcept, hasActivity: completedCount > 0 };
  }
  function withStatus(problem, submissions) {
    const attempts = submissions.filter(row => row.problem_id === problem.problem_id);
    return { ...problem, is_solved: attempts.some(row => row.status === 'Accepted'), user_attempts: attempts.length };
  }
  return {
    async graph(userId) {
      const data = await load(userId);
      return { nodes: data.nodes, edges: data.edges, node_count: data.nodes.length, edge_count: data.edges.length };
    },
    async detail(identifier, userId) {
      const data = await load(userId);
      const byId = /^\d+$/.test(identifier);
      const concept = data.nodes.find(node => byId ? node.concept_id === Number(identifier) : node.slug === identifier);
      if (!concept) return null;
      const prerequisites = data.edges.filter(edge => edge.target_id === concept.concept_id).map(edge => ({ ...data.nodes.find(node => node.concept_id === edge.source_id), relationship_strength: edge.relationship_strength }));
      const dependents = data.edges.filter(edge => edge.source_id === concept.concept_id).map(edge => ({ ...data.nodes.find(node => node.concept_id === edge.target_id), relationship_strength: edge.relationship_strength }));
      const problems = (data.problemByConcept.get(concept.concept_id) ?? []).map(problem => withStatus(problem, data.byConcept.get(concept.concept_id) ?? []))
        .sort((a, b) => rank[a.difficulty] - rank[b.difficulty] || a.problem_id - b.problem_id);
      return { ...concept, prerequisites, dependents, problems, total_problems: problems.length };
    },
    async analyze(target, userId) {
      const data = await load(userId);
      let selected = target ? data.nodes.find(node => node.slug === target || String(node.concept_id) === target) : null;
      if (target && !selected) return null;
      if (!selected) selected = data.nodes.find(node => node.status === 'needs_practice') ?? data.nodes[0];
      if (!selected) return null;
      const chain = prerequisiteOrder(selected.concept_id, data.edges, data.nodes);
      const weak = chain.filter(node => node.status === 'needs_practice');
      const unassessed = chain.filter(node => node.status === 'insufficient_data');
      const primary = weak[0] ?? unassessed[0] ?? (selected.status === 'needs_practice' ? selected : null);
      const practiceConcept = primary ?? selected;
      const candidates = (data.problemByConcept.get(practiceConcept.concept_id) ?? []).map(problem => withStatus(problem, data.byConcept.get(practiceConcept.concept_id) ?? []));
      const recommendations = candidates.filter(problem => !problem.is_solved)
        .sort((a, b) => rank[a.difficulty] - rank[b.difficulty] || a.problem_id - b.problem_id).slice(0, 4)
        .map(problem => ({ ...problem, reason: primary?.status === 'needs_practice'
          ? `Practice ${practiceConcept.name}: ${primary.questions_solved} of ${primary.questions_attempted} attempted problems solved; ${percent(primary.accepted_submissions, primary.total_submissions)}% of completed submissions accepted.`
          : `Build evidence for ${practiceConcept.name}; ${practiceConcept.total_submissions} completed submissions recorded.` }));
      const isNew = !data.hasActivity;
      const diagnosis_reason = isNew ? 'No completed submissions yet; no weak concepts have been identified.'
        : weak.length ? `Completed submissions indicate that ${weak[0].name} needs practice.`
          : unassessed.length ? `${unassessed[0].name} has not been assessed yet.`
            : primary ? `The selected concept ${selected.name} needs practice.` : 'No weak prerequisites detected from available evidence.';
      const evidence = primary?.status === 'needs_practice'
        ? `${primary.questions_solved} unique problems solved of ${primary.questions_attempted} attempted; ${primary.accepted_submissions} accepted of ${primary.total_submissions} completed submissions.`
        : primary ? `No completed submissions mapped to ${primary.name}; mastery is Not Assessed.`
          : isNew ? 'No completed submissions are available for this account.' : 'Prerequisites have no observed weak scores.';
      return { target_concept: selected, is_new_user: isNew, primary_bottleneck: primary, diagnosis_reason, evidence,
        prerequisite_chain: chain, learning_order: [...chain, selected].map(node => ({ concept_id: node.concept_id, name: node.name, slug: node.slug, status: node.status })),
        summary_counts: { total_prerequisites: chain.length, weak_count: weak.length, insufficient_data_count: unassessed.length,
          mastered_count: chain.filter(node => node.status === 'mastered').length }, recommendations };
    },
  };
}
export const detectiveService = createDetectiveService();
