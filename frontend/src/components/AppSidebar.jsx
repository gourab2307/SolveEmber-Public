import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, ChevronLeft, ChevronRight, Compass, History, Home, Layers3, Link2, LogIn, LogOut, Menu, Settings, Terminal, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SolveEmberLogo } from './SolveEmberLogo';

const storageKey = 'solveember:sidebar:collapsed';
const readCollapsed = () => { try { return localStorage.getItem(storageKey) === 'true'; } catch { return false; } };
const links = [
  { to: '/dashboard', label: 'Dashboard', icon: Home },
  { to: '/problems', label: 'Problems', icon: Terminal },
  { to: '/patterns', label: 'Patterns', icon: Layers3 },
  { to: '/detective', label: 'Concept Detective', icon: Compass },
  { to: '/submissions', label: 'Submissions', icon: History },
  { to: '/progress', label: 'My Progress', icon: BarChart3 },
  { to: '/settings/connections', label: 'Connected accounts', icon: Link2 },
];

export function AppSidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { try { localStorage.setItem(storageKey, String(collapsed)); } catch { /* Browser storage is optional. */ } }, [collapsed]);
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);
  const signOut = async () => { try { await logout(); navigate('/'); } catch { setError('Could not sign out. Please try again.'); } };
  const initials = user?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?';
  const content = compact => <>
    <div className="flex h-[76px] items-center justify-between gap-2 px-4"><Link to="/" aria-label="SolveEmber home" className="min-w-0">{compact ? <img src="/solveember-mark.svg" alt="SolveEmber" className="h-10 w-10"/> : <SolveEmberLogo compact/>}</Link><button type="button" onClick={() => setCollapsed(value => !value)} className="hidden rounded-lg p-2 text-ember-muted hover:bg-ember-elevated hover:text-white lg:block" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}</button></div>
    <nav className="flex-1 space-y-1 px-2 pt-4" aria-label="Application navigation">
      {links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} title={compact ? label : undefined} onClick={() => setMobileOpen(false)} className={({ isActive }) => `se-side-link flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive ? 'is-active' : ''}`}><Icon size={20} className="shrink-0"/><span className={compact ? 'sr-only' : 'truncate'}>{label}</span></NavLink>)}
      <div className="my-4 border-t border-ember-border"/>
      <NavLink to="/settings" end title={compact ? 'Settings' : undefined} onClick={() => setMobileOpen(false)} className={({ isActive }) => `se-side-link flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive ? 'is-active' : ''}`}><Settings size={20} className="shrink-0"/><span className={compact ? 'sr-only' : 'truncate'}>Settings</span></NavLink>
    </nav>
    <div className="border-t border-ember-border p-3">{user ? <div className="flex items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ember-coral text-xs font-bold text-ember-bg">{initials}</span>{!compact && <span className="min-w-0 flex-1 truncate text-sm font-semibold">{user.name}</span>}<button type="button" onClick={signOut} className="rounded p-1.5 text-ember-muted hover:text-ember-coral" aria-label="Sign out" title="Sign out"><LogOut size={18}/></button></div> : <Link to="/login" className="flex items-center gap-2 text-sm text-ember-muted hover:text-white"><LogIn size={19}/>{!compact && 'Sign in'}</Link>}{error && !compact && <p role="alert" className="mt-2 text-xs text-rose-400">{error}</p>}</div>
  </>;
  return <>
    <aside className={`se-sidebar sticky top-0 hidden h-screen shrink-0 flex-col border-r border-ember-border bg-ember-nav text-ember-text transition-[width] duration-300 lg:flex ${collapsed ? 'w-[76px]' : 'w-[250px]'}`}>{content(collapsed)}</aside>
    <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-ember-border bg-ember-nav px-4 lg:hidden"><Link to="/"><SolveEmberLogo compact/></Link><button type="button" aria-label="Open dashboard menu" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-ember-text"><Menu size={22}/></button></div>
    {mobileOpen && <div className="fixed inset-0 z-[60] lg:hidden"><button type="button" aria-label="Close dashboard menu" className="absolute inset-0 bg-black/70" onClick={() => setMobileOpen(false)}/><aside className="absolute inset-y-0 left-0 flex w-[min(88vw,300px)] flex-col bg-ember-nav text-ember-text shadow-2xl"><button type="button" aria-label="Close dashboard menu" onClick={() => setMobileOpen(false)} className="absolute right-3 top-5 rounded-lg p-2 text-ember-muted"><X size={20}/></button>{content(false)}</aside></div>}
  </>;
}
