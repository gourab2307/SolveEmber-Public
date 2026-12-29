import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

export function VerifyEmail() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { completeRegistration } = useAuth();
  const [challenge, setChallenge] = useState(state?.challenge_id);
  const [code, setCode] = useState('');
  const [expires, setExpires] = useState(state?.expires_in_seconds ?? 0);
  const [resend, setResend] = useState(state?.resend_in_seconds ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { const timer = setInterval(() => { setExpires(n => Math.max(0, n - 1)); setResend(n => Math.max(0, n - 1)); }, 1000); return () => clearInterval(timer); }, []);
  async function verify(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await completeRegistration(challenge, code); navigate(state?.from || '/dashboard', { replace: true }); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function resendCode() {
    setError(''); setBusy(true);
    try { const result = await api.auth.resendRegistration(challenge); setChallenge(result.data.challenge_id); setExpires(300); setResend(60); setCode(''); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <AuthLayout><h1 className="text-2xl font-bold text-white">Verify your email</h1><p className="mt-2 text-sm text-[#aeb0b5]">Enter the six-digit code sent to {state?.masked_email || 'your email'}.</p>
    {!challenge ? <p className="mt-5 text-sm text-[#aeb0b5]">Start registration to receive a code. <Link className="text-[#ff8a43]" to="/register">Register</Link></p> : <><form onSubmit={verify} className="mt-5 space-y-4"><label className="block text-sm" htmlFor="email-code">Verification code</label><input id="email-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full rounded-lg border border-[#3a3b40] bg-[#111214] p-3 text-center text-xl tracking-[.4em] text-white"/><p className="text-xs text-[#aeb0b5]">{expires ? `Code expires in ${Math.ceil(expires / 60)} min` : 'Code expired. Request a new one.'}</p>{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}<button disabled={busy || code.length !== 6 || !expires} className="w-full rounded-lg bg-[#ff7043] p-3 font-semibold text-black disabled:opacity-50">{busy ? 'Verifying…' : 'Verify email'}</button></form><button type="button" disabled={busy || resend > 0} onClick={resendCode} className="mt-4 text-sm text-[#ff8a43] disabled:text-[#aeb0b5]">{resend ? `Resend in ${resend}s` : 'Resend code'}</button></>}
    <p className="mt-4 text-sm"><Link className="text-[#ff8a43]" to="/register">Change email</Link></p></AuthLayout>;
}
