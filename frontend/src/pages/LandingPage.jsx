import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpenText, Check, Code2, Compass, Layers3, Lightbulb, RefreshCw, TerminalSquare, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import { HoneycombBackdrop } from '../components/HoneycombBackdrop';
import { AnimatedStat } from '../components/AnimatedStat';
import '../landing.css';

const codeRows = [
  <><span className="se-key">class</span> Solution {'{'}</>,
  <><span className="se-key">public</span>:</>,
  <>  <span className="se-type">bool</span> <span className="se-fn">isPalindrome</span>(string s) {'{'}</>,
  <>    string clean;</>,
  <>    <span className="se-key">for</span> (<span className="se-type">unsigned char</span> c : s) {'{'}</>,
  <>      <span className="se-key">if</span> (isalnum(c))</>,
  <>        clean += tolower(c);</>,
  <>    {'}'}</>,
  <>    <span className="se-key">return</span> equal(clean.begin(), clean.end(), clean.rbegin());</>,
  <>  {'}'}</>,
  <> {'}'};</>,
];
const statItems = [
  { key: 'problems', label: 'Problems', icon: BookOpenText },
  { key: 'patterns', label: 'Patterns', icon: Layers3 },
  { key: 'concepts', label: 'Concepts', icon: Lightbulb },
  { key: 'test_cases', label: 'Test cases', icon: TerminalSquare },
];
const features = [
  { icon: Code2, title: 'LeetCode-style C++ practice', description: 'Write C++17 solutions in a focused editor and test them against problem cases.' },
  { icon: Layers3, title: 'DSA pattern explorer', description: 'Recognize reusable approaches across related coding challenges.' },
  { icon: Compass, title: 'Concept Detective', description: 'Find connected concepts and see what to study next.' },
  { icon: TrendingUp, title: 'Personalized progress', description: 'Track submissions, solved problems and your practice streak.' },
];

function Preview() {
  return <div className="se-preview min-w-0 overflow-hidden rounded-2xl" aria-label="Illustrative C++17 editor preview">
    <div className="se-preview-head flex flex-wrap items-center gap-3 border-b border-ember-border px-5 py-4 sm:px-6"><Code2 className="text-ember-coral" size={25}/><strong className="text-base sm:text-lg">Valid Palindrome</strong><span className="rounded-lg border border-green-600/60 bg-green-900/30 px-2 py-0.5 text-sm font-semibold text-green-400">Easy</span><span className="ml-auto rounded-lg border border-ember-border bg-ember-elevated px-3 py-1 text-xs text-ember-text">C++17</span></div>
    <div className="se-code overflow-x-auto py-3 font-mono text-[12px] leading-[1.65] sm:text-[14px]"><div className="min-w-[515px]">{codeRows.map((line, index) => <div className="se-code-line flex" key={index}><span className="se-line-number w-12 shrink-0 pr-3 text-right select-none">{index + 1}</span><code className="block whitespace-pre px-4">{line}</code></div>)}</div></div>
    <div className="se-preview-result border-t border-ember-border px-5 py-4 sm:px-6"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="inline-flex items-center gap-2 font-semibold text-green-400"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-green-400 text-ember-bg"><Check size={13} strokeWidth={3}/></span>Accepted</span><span className="text-xs text-ember-muted">Illustrative sample</span></div><div className="grid grid-cols-[60px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-xs sm:grid-cols-[80px_minmax(0,1fr)] sm:text-sm"><span className="text-ember-muted">Input</span><code className="truncate rounded-lg border border-ember-border bg-ember-elevated px-3 py-2">s = <span className="text-ember-amber">"Race car"</span></code><span className="text-ember-muted">Output</span><code className="rounded-lg border border-ember-border bg-ember-elevated px-3 py-2 text-green-400">true</code></div></div>
  </div>;
}

export function LandingPage() {
  const landingRef = useRef(null);
  const heroRef = useRef(null);
  const animatedStats = useRef(new Set());
  const markAnimated = useCallback(key => animatedStats.current.add(key), []);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    api.public.stats(controller.signal).then(response => { if (!controller.signal.aborted) setStats(response.data); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message || 'Statistics are temporarily unavailable.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    const root = landingRef.current;
    if (!root || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.dataset.motion = 'on';
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }, { threshold: .12, rootMargin: '0px 0px -30px 0px' });
    root.querySelectorAll('.se-reveal').forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, []);
  return <div ref={landingRef} className="se-landing relative min-w-0 overflow-x-clip bg-ember-bg text-ember-text">
    <HoneycombBackdrop heroRef={heroRef} landingRef={landingRef}/>
    <div className="relative mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-10">
      <section ref={heroRef} className="se-hero grid min-w-0 items-center gap-12 py-10 lg:grid-cols-[minmax(0,.95fr)_minmax(0,1.05fr)] lg:gap-12 lg:py-16 xl:gap-20">
        <div className="min-w-0"><p className="se-eyebrow flex items-center gap-4 text-xs font-bold uppercase tracking-[.24em] sm:text-sm"><span className="h-[3px] w-9 bg-ember-coral"/> C++17 practice</p><h1 className="mt-7 text-[clamp(3.3rem,5.5vw,6rem)] font-bold leading-[1.07] tracking-[-.075em]"><span className="block">Think deeper.</span><span className="block">Solve smarter.</span><span className="se-gradient-text block">Master DSA.</span></h1><p className="mt-6 max-w-[600px] text-lg leading-relaxed text-ember-muted sm:text-xl">Strengthen your problem-solving skills and prepare for technical interviews through structured DSA practice.</p><div className="mt-8 flex flex-wrap gap-3"><Link to="/problems" className="se-button se-button-primary px-7 py-4 text-base font-semibold">Start practicing <ArrowRight size={20}/></Link><Link to="/patterns" className="se-button se-button-outline px-7 py-4 text-base font-semibold">Explore patterns</Link></div></div>
        <Preview/>
      </section>
      <section aria-label="Platform statistics" className="se-stats border-t border-ember-border py-9 sm:py-11">
        {loading ? <p role="status" className="text-center text-sm text-ember-muted">Loading platform statistics…</p> : error ? <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-ember-muted"><span>Platform statistics are temporarily unavailable.</span><button type="button" onClick={() => setAttempt(value => value + 1)} className="inline-flex items-center gap-1 text-ember-amber"><RefreshCw size={15}/> Retry</button></div> : <div className="grid grid-cols-2 gap-7 lg:grid-cols-4">{statItems.map(({ key, label, icon: Icon }) => <div key={key} className="flex items-center gap-4 sm:gap-5"><Icon className="h-8 w-8 shrink-0 text-ember-coral sm:h-10 sm:w-10" strokeWidth={1.7}/><div><AnimatedStat value={stats[key]} statKey={key} alreadyPlayed={animatedStats.current.has(key)} onPlayed={markAnimated}/><span className="mt-1 block text-sm text-ember-muted sm:text-base">{label}</span></div></div>)}</div>}
      </section>
      <section className="py-20 sm:py-24"><div className="se-reveal max-w-2xl"><p className="se-section-label">Built for deliberate practice</p><h2 className="se-section-heading">Everything you need to keep improving.</h2><p className="mt-4 text-ember-muted">A clear path from the first problem to a stronger problem-solving habit.</p></div><div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{features.map(({ icon: Icon, title, description }) => <article key={title} className="se-feature se-reveal rounded-2xl border border-ember-border bg-ember-card p-6"><span className="inline-flex rounded-xl bg-ember-coral/10 p-3 text-ember-coral"><Icon size={24}/></span><h3 className="mt-6 text-lg font-semibold">{title}</h3><p className="mt-3 text-sm leading-relaxed text-ember-muted">{description}</p></article>)}</div></section>
      <section className="border-t border-ember-border py-20 sm:py-24"><div className="se-reveal"><p className="se-section-label">How it works</p><h2 className="se-section-heading">Practice with purpose.</h2></div><div className="mt-10 grid gap-6 md:grid-cols-3">{[['01','Choose a problem','Find a challenge by topic or difficulty.'],['02','Write and test','Build your C++17 solution and try public cases.'],['03','Submit and track','Evaluate your solution and follow your progress.']].map(([number,title,description]) => <article key={number} className="se-reveal border-t border-ember-border pt-5"><span className="font-mono text-sm text-ember-coral">{number}</span><h3 className="mt-4 text-xl font-semibold">{title}</h3><p className="mt-2 text-sm text-ember-muted">{description}</p></article>)}</div></section>
      <section className="se-cta mb-20 flex flex-col items-start justify-between gap-6 rounded-3xl border border-ember-border bg-ember-card px-7 py-10 sm:px-10 md:flex-row md:items-center"><div><p className="se-section-label">Your next step</p><h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Ready to sharpen your skills?</h2></div><Link to="/problems" className="se-button se-button-primary px-6 py-4 font-semibold">Start practicing <ArrowRight size={19}/></Link></section>
    </div>
  </div>;
}
