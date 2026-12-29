import React from 'react';
import { Link } from 'react-router-dom';
import { SolveEmberLogo } from './SolveEmberLogo';

export function LandingFooter() {
  return <footer className="se-footer relative z-10 border-t border-ember-border bg-ember-bg">
    <div className="mx-auto flex w-[calc(100%-2rem)] max-w-[1400px] flex-col gap-8 py-10 sm:flex-row sm:items-center sm:justify-between">
      <div><Link to="/"><SolveEmberLogo compact/></Link><p className="mt-2 text-xs text-ember-muted">Built from the original CodeBench DBMS project · B.Tech CSE Database Laboratory</p></div>
      <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ember-muted" aria-label="Footer navigation"><Link to="/problems">Problems</Link><Link to="/patterns">Patterns</Link><Link to="/detective">Concept Detective</Link><Link to="/dashboard">Dashboard</Link></nav>
    </div>
  </footer>;
}
