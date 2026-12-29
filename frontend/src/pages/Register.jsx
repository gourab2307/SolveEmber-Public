import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { passwordFeedback } from '../utils/authFeedback';
import { api } from '../services/api';

const field = 'mt-1.5 w-full rounded-lg border border-[#3a3b40] bg-[#111214] px-3 py-2.5 text-sm text-white placeholder:text-[#777982] outline-none focus:border-[#ff7043] focus:ring-1 focus:ring-[#ff7043]';
export const Register = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const passwordBytes = new TextEncoder().encode(password).length;
  const strength = passwordFeedback(password);
  const handleSubmit = async event => {
    event.preventDefault(); setError(null);
    if (name.trim().length < 2) { setError('Name must be at least 2 characters.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
    if (password.length < 8 || passwordBytes > 72) { setError('Password must be 8–72 bytes.'); return; }
    setLoading(true);
    try { const result = await api.auth.startRegistration({ name, email, password }); navigate('/verify-email', { state: { ...result.data, from: location.state?.from }, replace:true }); }
    catch (failure) { setError(failure.message || 'Registration failed.'); }
    finally { setLoading(false); }
  };
  return <AuthLayout><h1 className="text-2xl font-bold text-white sm:text-3xl">Create your account</h1><p className="mt-1 text-sm text-[#aeb0b5]">Start your coding journey. Email verification is required.</p>
    {error && <p role="alert" className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
    <form onSubmit={handleSubmit} className="mt-5 space-y-3"><div><label htmlFor="register-name" className="text-sm font-medium">Full name</label><input id="register-name" type="text" required autoComplete="name" value={name} onChange={event => setName(event.target.value)} className={field}/></div><div><label htmlFor="register-email" className="text-sm font-medium">Email</label><input id="register-email" type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={field}/></div><div><label htmlFor="register-password" className="text-sm font-medium">Password</label><div className="relative"><input id="register-password" type={showPassword ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className={`${field} pr-12`} aria-describedby="password-guidance"/><button type="button" onClick={() => setShowPassword(value => !value)} className="absolute right-2 top-3 rounded p-1.5 text-[#aeb0b5] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff7043]" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div><p id="password-guidance" className="mt-1 text-xs text-[#aeb0b5]">8–72 bytes required{strength ? ` · ${strength}` : ''}</p></div><div><label htmlFor="register-confirm" className="text-sm font-medium">Confirm password</label><div className="relative"><input id="register-confirm" type={showConfirm ? 'text' : 'password'} required autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className={`${field} pr-12`} aria-describedby="password-match"/><button type="button" onClick={() => setShowConfirm(value => !value)} className="absolute right-2 top-3 rounded p-1.5 text-[#aeb0b5] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff7043]" aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}>{showConfirm ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div><p id="password-match" aria-live="polite" className={`mt-1 text-xs ${confirmPassword && password !== confirmPassword ? 'text-rose-300' : 'text-emerald-400'}`}>{confirmPassword ? password === confirmPassword ? 'Passwords match' : 'Passwords do not match' : ''}</p></div><button type="submit" disabled={loading} className="w-full rounded-lg bg-[#ff7043] px-4 py-2.5 text-sm font-semibold text-black hover:bg-[#ff8a5c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb454] disabled:opacity-60">{loading ? 'Creating account…' : 'Create account'}</button></form>
    <p className="mt-4 text-center text-sm text-[#aeb0b5]">Already have an account? <Link to="/login" state={location.state} className="font-semibold text-[#ff8a43] hover:underline">Sign in</Link></p>
  </AuthLayout>;
};
