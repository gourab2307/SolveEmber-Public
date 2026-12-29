export function prerequisiteView(graph, selectedId) {
  const byId = new Map((graph?.nodes || []).map(node => [node.concept_id, node]));
  const parents = new Map();
  for (const edge of graph?.edges || []) {
    if (!byId.has(edge.source_id) || !byId.has(edge.target_id)) continue;
    if (!parents.has(edge.target_id)) parents.set(edge.target_id, []);
    parents.get(edge.target_id).push(edge.source_id);
  }
  const ids = new Set();
  function visit(id) {
    if (ids.has(id) || !byId.has(id)) return;
    ids.add(id);
    for (const parent of parents.get(id) || []) visit(parent);
  }
  visit(selectedId);
  const levels = new Map();
  function depth(id, seen = new Set()) {
    if (seen.has(id)) return 0;
    const next = new Set(seen); next.add(id);
    return Math.max(0, ...(parents.get(id) || []).filter(parent => ids.has(parent)).map(parent => depth(parent, next) + 1));
  }
  for (const id of ids) levels.set(id, depth(id));
  const groups = new Map();
  for (const id of ids) { const level = levels.get(id); if (!groups.has(level)) groups.set(level, []); groups.get(level).push(id); }
  const maxLevel = Math.max(0, ...levels.values());
  const positions = new Map();
  for (const [level, group] of groups) group.sort((a,b)=>a-b).forEach((id,index) => positions.set(id, { x: 20 + (maxLevel - level) * 220, y: 20 + index * 76 }));
  const nodes = [...ids].map(id => ({ ...byId.get(id), ...positions.get(id) }));
  const edges = (graph?.edges || []).filter(edge => ids.has(edge.source_id) && ids.has(edge.target_id) && edge.source_id !== edge.target_id && levels.get(edge.source_id) > levels.get(edge.target_id));
  return { nodes, edges, positions, width: Math.max(240, (maxLevel + 1) * 220 + 20), height: Math.max(100, ...[...groups.values()].map(group => group.length * 76 + 20)) };
}
