import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthLayout } from '../components/AuthLayout';

const field = 'mt-1.5 w-full rounded-lg border border-[#3a3b40] bg-[#111214] px-3 py-2.5 text-sm text-white placeholder:text-[#777982] outline-none focus:border-[#ff7043] focus:ring-1 focus:ring-[#ff7043]';
export const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const handleSubmit = async event => {
    event.preventDefault(); setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !password) { setError('Enter a valid email and password.'); return; }
    setLoading(true);
    try { await login(email, password); navigate(location.state?.from || '/dashboard', { replace:true }); }
    catch (failure) { setError(failure.message || 'Login failed. Check credentials.'); }
    finally { setLoading(false); }
  };
  return <AuthLayout><h1 className="text-2xl font-bold text-white sm:text-3xl">Welcome back</h1><p className="mt-1 text-sm text-[#aeb0b5]">Continue your coding journey.</p>
    {error && <p role="alert" className="mt-5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
    <form onSubmit={handleSubmit} className="mt-6 space-y-4"><div><label htmlFor="login-email" className="text-sm font-medium">Email</label><input id="login-email" type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" className={field}/></div><div><label htmlFor="login-password" className="text-sm font-medium">Password</label><div className="relative"><input id="login-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className={`${field} pr-12`}/><button type="button" onClick={() => setShowPassword(value => !value)} className="absolute right-2 top-3 rounded p-1.5 text-[#aeb0b5] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff7043]" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></div><button type="submit" disabled={loading} className="w-full rounded-lg bg-[#ff7043] px-4 py-2.5 text-sm font-semibold text-black hover:bg-[#ff8a5c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb454] disabled:opacity-60">{loading ? 'Signing in…' : 'Sign In'}</button></form>
    <p className="mt-3 text-center text-sm"><Link to="/forgot-password" className="font-semibold text-[#ff8a43] hover:underline">Forgot password?</Link></p><p className="mt-5 text-center text-sm text-[#aeb0b5]">New to SolveEmber? <Link to="/register" state={location.state} className="font-semibold text-[#ff8a43] hover:underline">Create an account</Link></p>
  </AuthLayout>;
};
