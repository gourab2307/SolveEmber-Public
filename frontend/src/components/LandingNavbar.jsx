import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SolveEmberLogo } from './SolveEmberLogo';

export function LandingNavbar() {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 16);
    update(); window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  const close = () => setOpen(false);
  const signOut = async () => {
    try { await logout(); close(); navigate('/'); }
    catch { setError('Could not sign out. Please try again.'); }
  };
  return <header className="se-header sticky top-3 z-50 mx-auto mt-3 w-[calc(100%-2rem)] max-w-[1400px]">
    <div className={`se-nav flex min-h-[74px] items-center justify-between gap-4 rounded-[20px] px-5 sm:px-7 ${scrolled ? 'is-scrolled' : ''}`}>
      <Link to="/" aria-label="SolveEmber home"><SolveEmberLogo compact/></Link>
      <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
        <Link to="/problems">Problems</Link><Link to="/patterns">Patterns</Link><Link to="/detective">Concept Detective</Link>
      </nav>
      <div className="hidden items-center gap-5 lg:flex">
        {isLoading ? <span className="text-sm text-ember-muted">Checking session…</span> : user ? <>
          <Link to="/dashboard">Dashboard</Link>
          <details className="relative"><summary className="cursor-pointer list-none text-sm">{user.name} ▾</summary><div className="absolute right-0 top-full mt-3 w-44 rounded-xl border border-ember-border bg-ember-card p-2 shadow-xl"><Link to="/progress" className="block rounded-lg px-3 py-2 text-sm hover:bg-ember-elevated">My profile</Link><Link to="/submissions" className="block rounded-lg px-3 py-2 text-sm hover:bg-ember-elevated">Submissions</Link><button type="button" onClick={signOut} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-ember-elevated">Sign out</button></div></details>
        </> : <><Link to="/login">Sign in</Link><Link to="/register" className="se-button se-button-primary px-5 py-3">Get started <ArrowRight size={18}/></Link></>}
      </div>
      <button type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(value => !value)} className="rounded-lg p-2 text-white lg:hidden">{open ? <X/> : <Menu/>}</button>
    </div>
    {open && <nav className="se-mobile-nav absolute inset-x-0 top-full mt-2 grid gap-1 rounded-2xl border border-ember-border bg-ember-nav p-3 shadow-2xl lg:hidden" aria-label="Mobile navigation">
      {[["Problems","/problems"],["Patterns","/patterns"],["Concept Detective","/detective"]].map(([label, to]) => <Link key={to} to={to} onClick={close}>{label}</Link>)}
      <div className="my-1 h-px bg-ember-border"/>
      {user ? <><Link to="/dashboard" onClick={close}>Dashboard</Link><Link to="/progress" onClick={close}>My profile</Link><Link to="/submissions" onClick={close}>Submissions</Link><button type="button" onClick={signOut}>Sign out</button></> : <><Link to="/login" onClick={close}>Sign in</Link><Link to="/register" onClick={close}>Get started</Link></>}
    </nav>}
    {error && <p role="alert" className="mt-2 text-right text-sm text-rose-400">{error}</p>}
  </header>;
}
