import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Network, RotateCcw, Search } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { prerequisiteView } from '../utils/conceptGraph';
import { conceptDescription, conceptName, learningReason } from '../utils/conceptPresentation';
import '../dashboard.css';

const label = { insufficient_data: 'Not assessed', needs_practice: 'Needs practice', mastered: 'Mastered' };
const dot = { insufficient_data: '#73777f', needs_practice: '#ff8a43', mastered: '#42d99a' };
const panel = 'rounded-xl border border-ember-border bg-ember-card p-4 sm:p-5';

function ConceptMap({ graph, current, selected, onSelect }) {
  const view = useMemo(() => prerequisiteView(graph, current.concept_id), [graph, current.concept_id]);
  return <details className={panel}>
    <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-ember-text marker:hidden">
      <Network size={18} className="text-ember-coral"/> View concept map
      <span className="ml-auto text-xs font-normal text-ember-muted">Explore prerequisites</span>
    </summary>
    <p className="mt-3 text-sm text-ember-muted">Arrows show which ideas come before {conceptName(current)}. Select a concept to explore it.</p>
    <div className="mt-3 hidden max-h-[420px] overflow-auto rounded-lg border border-ember-border bg-ember-elevated p-2 md:block">
      <svg width={view.width} height={view.height} role="img" aria-label={`Prerequisite map for ${conceptName(current)}`}>
        <defs><marker id="concept-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#71747b"/></marker></defs>
        {view.edges.map(edge => {
          const a = view.positions.get(edge.source_id), b = view.positions.get(edge.target_id);
          return <path key={edge.prerequisite_id || `${edge.source_id}-${edge.target_id}`} d={`M ${a.x + 180} ${a.y + 25} L ${b.x} ${b.y + 25}`} stroke="#71747b" strokeWidth="1.5" fill="none" markerEnd="url(#concept-arrow)"/>;
        })}
        {view.nodes.map(node => <g key={node.concept_id} role="button" tabIndex="0" aria-label={`Select ${conceptName(node)}, ${label[node.status]}`}
          onClick={() => onSelect(node.slug)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(node.slug); } }} className="cursor-pointer">
          <title>{conceptName(node)} · {label[node.status]}</title>
          <rect x={node.x} y={node.y} width="180" height="50" rx="8" fill="#1d1f23" stroke={node.slug === selected ? '#61a7ff' : dot[node.status]} strokeWidth={node.slug === selected ? 2.5 : 1.5}/>
          <circle cx={node.x + 13} cy={node.y + 25} r="5" fill={dot[node.status]}/>
          <text x={node.x + 25} y={node.y + 21} fill="#f1f1f3" fontSize="11" fontWeight="600">{conceptName(node).length > 23 ? `${conceptName(node).slice(0, 22)}…` : conceptName(node)}</text>
          <text x={node.x + 25} y={node.y + 38} fill="#aeb0b5" fontSize="10">{label[node.status]}</text>
        </g>)}
      </svg>
    </div>
    <div className="mt-3 space-y-2 md:hidden" aria-label="Prerequisite list">
      {view.nodes.map(node => <button key={node.concept_id} type="button" onClick={() => onSelect(node.slug)}
        className="flex w-full items-center gap-2 rounded-lg border border-ember-border bg-ember-elevated px-3 py-2 text-left text-sm"
        style={{ borderColor: node.slug === selected ? '#61a7ff' : undefined }}>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot[node.status] }}/>{conceptName(node)}
        <span className="ml-auto text-xs text-ember-muted">{label[node.status]}</span>
      </button>)}
    </div>
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-ember-muted">
      {Object.entries(label).map(([key, name]) => <span key={key} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: dot[key] }}/>{name}</span>)}
      <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-[#61a7ff]"/>Selected</span>
    </div>
  </details>;
}

export const ConceptDetective = () => {
  const { user, isLoading } = useAuth();
  const [graph, setGraph] = useState(null);
  const [selected, setSelected] = useState('');
  const [search, setSearch] = useState('');
  const [diagnosis, setDiagnosis] = useState(null);
  const [graphError, setGraphError] = useState('');
  const [analysisError, setAnalysisError] = useState('');
  const [loading, setLoading] = useState(true);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    let active = true;
    setLoading(true);
    api.detective.getGraph().then(result => {
      if (!active) return;
      setGraph(result.data);
      setGraphError('');
      setSelected(current => result.data.nodes.some(node => node.slug === current) ? current : result.data.nodes[0]?.slug || '');
    }).catch(error => { if (active) setGraphError(error.message || 'Concepts are unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isLoading, user?.user_id]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    setDiagnosis(null);
    setAnalysisError('');
    setAnalysisLoading(true);
    api.detective.getAnalysis(selected).then(result => { if (active) setDiagnosis(result.data); })
      .catch(error => { if (active) setAnalysisError(error.message || 'Recommendations are unavailable.'); })
      .finally(() => { if (active) setAnalysisLoading(false); });
    return () => { active = false; };
  }, [selected, user?.user_id]);

  const nodes = graph?.nodes || [];
  const current = nodes.find(node => node.slug === selected);
  const filtered = nodes.filter(node => `${node.name} ${conceptName(node)} ${node.category}`.toLowerCase().includes(search.trim().toLowerCase()));
  const direct = (graph?.edges || []).filter(edge => edge.target_id === current?.concept_id).map(edge => nodes.find(node => node.concept_id === edge.source_id)).filter(Boolean);
  const counts = {
    mastered: nodes.filter(node => node.status === 'mastered').length,
    needs_practice: nodes.filter(node => node.status === 'needs_practice').length,
    insufficient_data: nodes.filter(node => node.status === 'insufficient_data').length,
  };
  const hasSubmissions = diagnosis ? !diagnosis.is_new_user : nodes.some(node => node.total_submissions > 0);
  const select = slug => { setSelected(slug); setSearch(''); };

  return <div className="min-h-screen min-w-0 bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-8">
    <div className="mx-auto max-w-7xl space-y-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Concept Detective</h1>
        <p className="mt-1 text-sm text-ember-muted">Discover what to practise next.</p>
      </header>
      <section className={panel} aria-label="How Concept Detective works">
        <p className="text-sm leading-6 text-ember-muted">
          Concepts are connected by prerequisites. Explore a topic, follow the suggested order, and open a practice problem.
          After you submit solutions, your completed submissions help identify concepts you have mastered and those that need more practice.
        </p>
      </section>

      <div className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Concept progress summary">
        {[
          ['Mastered', counts.mastered, 'text-emerald-400'],
          ['Needs practice', counts.needs_practice, 'text-orange-400'],
          ['Not assessed', counts.insufficient_data, 'text-ember-muted'],
        ].map(([name, value, color]) => <div key={name} className={panel}>
          <p className="text-xs text-ember-muted">{name}</p>
          <p className={`mt-1 text-xl font-semibold ${color}`}>{loading ? '—' : value}</p>
        </div>)}
      </div>

      {!loading && !graphError && !hasSubmissions && <section className="rounded-xl border border-ember-coral/40 bg-ember-card p-4 sm:p-5" aria-label="Getting started">
        <h2 className="font-semibold">Your learning path starts here</h2>
        <p className="mt-1 text-sm leading-6 text-ember-muted">No completed submissions have assessed your concepts yet. Explore the steps below, solve a problem, and submit your solution to receive personalised analysis.</p>
        <Link to="/problems" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-ember-coral hover:underline">Browse problems <ArrowRight size={15}/></Link>
      </section>}

      <section className={panel} aria-label="Choose a concept">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[180px] flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-ember-muted"/><span className="sr-only">Search concepts</span>
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search concepts" className="h-10 w-full rounded-lg border border-ember-border bg-ember-elevated pl-9 pr-3 text-sm outline-none focus:border-ember-coral"/>
          </label>
          <label className="min-w-[180px] flex-1"><span className="sr-only">Select concept</span>
            <select value={selected} onChange={event => select(event.target.value)} className="h-10 w-full rounded-lg border border-ember-border bg-ember-elevated px-3 text-sm outline-none focus:border-ember-coral">
              {nodes.map(node => <option key={node.concept_id} value={node.slug}>{conceptName(node)} · {node.category}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => { setSearch(''); setSelected(nodes[0]?.slug || ''); }} className="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm text-ember-coral hover:bg-ember-elevated"><RotateCcw size={15}/> Reset view</button>
        </div>
        {search.trim() && <div className="mt-3 flex max-h-36 flex-wrap gap-2 overflow-y-auto">
          {filtered.length ? filtered.map(node => <button key={node.concept_id} type="button" onClick={() => select(node.slug)}
            className="rounded-lg border border-ember-border bg-ember-elevated px-2.5 py-1.5 text-xs hover:border-ember-coral">{conceptName(node)}</button>)
            : <p className="text-sm text-ember-muted">No matching concepts.</p>}
        </div>}
      </section>

      {loading ? <p role="status" className="text-sm text-ember-muted">Loading concepts…</p>
        : graphError ? <p role="alert" className="text-sm text-rose-400">{graphError}</p>
          : !current ? <p className="text-sm text-ember-muted">No concepts are available yet.</p> : <>
            <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
              <section className={panel} aria-label="Suggested learning path">
                <h2 className="font-semibold">{hasSubmissions ? 'Recommended learning path' : 'Suggested starting path'}</h2>
                <p className="mt-1 text-sm text-ember-muted">Start with the foundations, then work toward {conceptName(current)}.</p>
                {analysisLoading ? <p role="status" className="mt-3 text-sm text-ember-muted">Loading learning path…</p>
                  : analysisError ? <p role="alert" className="mt-3 text-sm text-rose-400">{analysisError}</p>
                    : diagnosis?.learning_order?.length ? <ol className="mt-4 space-y-2">
                      {diagnosis.learning_order.map((item, index) => <li key={item.concept_id}>
                        <button type="button" onClick={() => select(item.slug)}
                          className={`flex w-full min-w-0 items-start gap-3 rounded-lg border bg-ember-elevated p-3 text-left transition-colors hover:border-ember-coral ${item.slug === selected ? 'border-ember-coral' : 'border-ember-border'}`}>
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ember-card text-xs font-bold text-ember-coral">{index + 1}</span>
                          <span className="min-w-0 flex-1"><span className="block font-medium">{conceptName(item)}</span>
                            <span className="mt-0.5 block text-xs text-ember-muted">{learningReason(item, hasSubmissions)}</span></span>
                          <span className="shrink-0 text-xs" style={{ color: dot[item.status] }}>{label[item.status]}</span>
                        </button>
                      </li>)}
                    </ol> : <p className="mt-3 text-sm text-ember-muted">No prerequisite steps are available for this concept.</p>}
                {hasSubmissions && diagnosis?.diagnosis_reason && <p className="mt-3 text-sm text-ember-muted">{diagnosis.diagnosis_reason}</p>}
              </section>

              <section className={panel} aria-label="Selected concept details">
                <span className="text-xs font-medium text-ember-coral">{current.category}</span>
                <h2 className="mt-1 text-xl font-semibold">{conceptName(current)}</h2>
                <p className="mt-2 text-sm leading-6 text-ember-muted">{conceptDescription(current)}</p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><span className="block text-xs text-ember-muted">Status</span><span style={{ color: dot[current.status] }}>{label[current.status]}</span></div>
                  <div><span className="block text-xs text-ember-muted">Mastery score</span>{current.mastery_score == null ? 'Not assessed' : `${current.mastery_score}/100`}</div>
                  <div><span className="block text-xs text-ember-muted">Problems attempted</span>{current.questions_attempted}</div>
                  <div><span className="block text-xs text-ember-muted">Problems solved</span>{current.questions_solved}</div>
                </div>
                <h3 className="mt-4 text-sm font-semibold">Learn these first</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {direct.length ? direct.map(node => <button key={node.concept_id} type="button" onClick={() => select(node.slug)}
                    className="rounded-lg border border-ember-border bg-ember-elevated px-2 py-1 text-xs hover:border-ember-coral">{conceptName(node)}</button>)
                    : <span className="text-xs text-ember-muted">This is a foundation concept.</span>}
                </div>
                {hasSubmissions && diagnosis?.evidence && <p className="mt-4 text-xs leading-5 text-ember-muted">{diagnosis.evidence}</p>}
              </section>
            </div>

            <section className={panel} aria-label="Practice problems">
              <h2 className="font-semibold">{hasSubmissions ? 'Recommended practice' : 'Start practising'}</h2>
              <p className="mt-1 text-sm text-ember-muted">{hasSubmissions ? 'These unsolved problems are linked to the next concept in your path.' : 'These problems are linked to this concept. Submit a solution to start building your progress.'}</p>
              {analysisLoading ? <p role="status" className="mt-3 text-sm text-ember-muted">Loading practice problems…</p>
                : analysisError ? <p role="alert" className="mt-3 text-sm text-rose-400">{analysisError}</p>
                  : diagnosis?.recommendations?.length ? <div className="mt-3 divide-y divide-ember-border">
                    {diagnosis.recommendations.map(item => <div key={item.problem_id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                      <span className="min-w-0 flex-1 font-medium">{item.title}</span>
                      <DifficultyBadge difficulty={item.difficulty}/>
                      <p className="w-full text-xs text-ember-muted sm:order-3">{hasSubmissions ? item.reason : `Practise ${conceptName(diagnosis.primary_bottleneck || current)} with this mapped problem.`}</p>
                      <Link to={`/problems/${item.slug}`} className="inline-flex items-center gap-1 rounded-lg bg-ember-coral px-3 py-1.5 font-semibold text-black hover:brightness-110">Solve <ArrowRight size={14}/></Link>
                    </div>)}
                  </div> : <p className="mt-3 text-sm text-ember-muted">No unsolved practice problems are mapped to this learning step.</p>}
            </section>

            <ConceptMap graph={graph} current={current} selected={selected} onSelect={select}/>
          </>}
    </div>
  </div>;
};
