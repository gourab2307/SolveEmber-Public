import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Terminal, History, BarChart3, LogIn, LogOut, UserPlus, Menu, X, Layers, Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SolveEmberLogo } from './SolveEmberLogo';
export const Navbar = () => {
    const { user, logout, isAuthenticated, isLoading } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [authError, setAuthError] = useState('');
    const signOut = async () => {
        setAuthError('');
        try {
            await logout();
            setMobileMenuOpen(false);
            navigate('/');
        }
        catch (error) {
            setAuthError(error.message || 'Could not sign out. Please try again.');
        }
    };
    const isActive = (path) => location.pathname === path;
    return (<header className="sticky top-0 z-50 bg-slate-900/90 backdrop-blur border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center transition-opacity hover:opacity-80"><SolveEmberLogo compact/></Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-1">
            <Link to="/dashboard" className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${isActive('/dashboard') ? 'bg-slate-800 text-sky-400' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`}>
              <LayoutDashboard className="w-4 h-4"/>
              Dashboard
            </Link>

            <Link to="/problems" className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${isActive('/problems') ? 'bg-slate-800 text-sky-400' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`}>
              <Terminal className="w-4 h-4"/>
              Problems
            </Link>

            <Link to="/patterns" className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${isActive('/patterns') || location.pathname.startsWith('/patterns/') ? 'bg-slate-800 text-sky-400' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`}>
              <Layers className="w-4 h-4"/>
              DSA Patterns
            </Link>

            <Link to="/detective" className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${isActive('/detective') ? 'bg-slate-800 text-sky-400' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`}>
              <Compass className="w-4 h-4"/>
              Concept Detective
            </Link>

            <Link to="/submissions" className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${isActive('/submissions') ? 'bg-slate-800 text-sky-400' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`}>
              <History className="w-4 h-4"/>
              Submissions
            </Link>

            <Link to="/progress" className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${isActive('/progress') ? 'bg-slate-800 text-sky-400' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`}>
              <BarChart3 className="w-4 h-4"/>
              My Progress
            </Link>
          </nav>

          {/* User Auth Controls */}
          <div className="hidden md:flex items-center space-x-3">
            {isLoading ? <span className="text-xs text-slate-400">Checking session...</span> : isAuthenticated && user ? (<details className="relative group">
                <summary className="cursor-pointer list-none flex flex-col text-right px-3 py-1 rounded-lg hover:bg-slate-800">
                  <span className="text-sm font-medium text-slate-200">{user.name} ▾</span>
                  <span className="text-xs text-slate-400 font-mono truncate max-w-[140px]">{user.email}</span>
                </summary>
                <div className="absolute right-0 mt-2 w-48 rounded-lg bg-slate-900 border border-slate-700 shadow-xl p-2 space-y-1">
                  <Link to="/progress" className="block px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 rounded">My Profile</Link>
                  <button onClick={signOut} className="w-full text-left px-3 py-2 text-sm text-rose-400 hover:bg-slate-800 rounded flex items-center gap-2"><LogOut className="w-4 h-4"/> Sign Out</button>
                </div>
              </details>) : (<div className="flex items-center space-x-2">
                <Link to="/login" className="px-3.5 py-1.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5">
                  <LogIn className="w-4 h-4"/>
                  Sign In
                </Link>
                <Link to="/register" className="px-3.5 py-1.5 text-sm font-medium text-white bg-sky-600 hover:bg-sky-500 rounded-lg shadow-sm shadow-sky-600/30 transition-colors flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4"/>
                  Register
                </Link>
              </div>)}
          </div>

          {/* Mobile hamburger menu toggle */}
          <div className="flex md:hidden">
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 focus:outline-none">
              {mobileMenuOpen ? <X className="w-6 h-6"/> : <Menu className="w-6 h-6"/>}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (<div className="md:hidden border-b border-slate-800 bg-slate-900 px-4 pt-2 pb-4 space-y-2">
          <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-slate-200 hover:bg-slate-800">
            Dashboard
          </Link>
          <Link to="/problems" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-slate-200 hover:bg-slate-800">
            Problems
          </Link>
          <Link to="/patterns" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-slate-200 hover:bg-slate-800">
            DSA Patterns
          </Link>
          <Link to="/detective" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-slate-200 hover:bg-slate-800">
            Concept Detective
          </Link>
          <Link to="/submissions" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-slate-200 hover:bg-slate-800">
            Submissions
          </Link>
          <Link to="/progress" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-slate-200 hover:bg-slate-800">
            My Progress
          </Link>

          <div className="pt-3 border-t border-slate-800">
            {isLoading ? <span className="text-xs text-slate-400">Checking session...</span> : isAuthenticated && user ? (<div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-200">{user.name}</div>
                  <div className="text-xs text-slate-400">{user.email}</div>
                </div>
                <button onClick={signOut} className="px-3 py-1.5 text-xs text-rose-400 bg-rose-500/10 rounded-md">
                  Sign Out
                </button>
              </div>) : (<div className="grid grid-cols-2 gap-2">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="text-center px-3 py-2 text-sm text-slate-300 bg-slate-800 rounded-md">
                  Sign In
                </Link>
                <Link to="/register" onClick={() => setMobileMenuOpen(false)} className="text-center px-3 py-2 text-sm text-white bg-sky-600 rounded-md">
                  Register
                </Link>
              </div>)}
          </div>
        </div>)}
      {authError && <p role="alert" className="text-xs text-rose-400 px-4 pb-2 text-right">{authError}</p>}
    </header>);
};
