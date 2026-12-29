import React from 'react';
import { Link } from 'react-router-dom';
import { Github, Mail } from 'lucide-react';
import { SolveEmberLogo } from './SolveEmberLogo';

export function LandingFooter() {
  return <footer className="se-footer relative z-10 border-t border-ember-border bg-ember-bg">
    <div className="mx-auto flex w-[calc(100%-2rem)] max-w-[1400px] flex-col gap-8 py-10 sm:flex-row sm:items-center sm:justify-between">
      <div><Link to="/" aria-label="SolveEmber home"><SolveEmberLogo compact/></Link><p className="mt-2 text-xs text-ember-muted">© 2026 SolveEmber. Developed by Gourab Taran.</p></div>
      <div className="flex flex-col gap-4 sm:items-end">
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ember-muted" aria-label="Footer navigation"><Link to="/problems">Problems</Link><Link to="/patterns">Patterns</Link><Link to="/detective">Concept Detective</Link><Link to="/dashboard">Dashboard</Link></nav>
        <div className="flex items-center gap-2" aria-label="Contact links">
          <a href="https://github.com/gourab2307" target="_blank" rel="noopener noreferrer" aria-label="Gourab Taran on GitHub" className="rounded-lg border border-ember-border p-2 text-ember-muted transition-colors hover:border-ember-coral hover:text-ember-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-coral"><Github size={18}/></a>
          <a href="mailto:gourabtaran2005@gmail.com" aria-label="Email Gourab Taran" className="rounded-lg border border-ember-border p-2 text-ember-muted transition-colors hover:border-ember-coral hover:text-ember-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-coral"><Mail size={18}/></a>
        </div>
      </div>
    </div>
  </footer>;
}
