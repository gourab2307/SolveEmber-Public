import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { api } from '../services/api';
import { passwordFeedback } from '../utils/authFeedback';

export function ResetPassword() {
  const { state } = useLocation();
  const [challenge, setChallenge] = useState(state?.challenge_id);
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [expires, setExpires] = useState(state?.expires_in_seconds ?? 0);
  const [resend, setResend] = useState(state?.resend_in_seconds ?? 0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { const timer = setInterval(() => { setExpires(n => Math.max(0, n - 1)); setResend(n => Math.max(0, n - 1)); }, 1000); return () => clearInterval(timer); }, []);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (!token) { const result = await api.auth.verifyPasswordReset(challenge, code); setToken(result.data.reset_token); setExpires(result.data.expires_in_seconds); }
      else { if (password !== confirm) throw new Error('Passwords do not match.'); await api.auth.completePasswordReset(token, password, confirm); setDone(true); setToken(''); }
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function resendCode() {
    setBusy(true); setError('');
    try { const result = await api.auth.resendPasswordReset(challenge); setChallenge(result.data.challenge_id); setExpires(300); setResend(60); setCode(''); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <AuthLayout><h1 className="text-2xl font-bold text-white">Reset password</h1>{done ? <p className="mt-5 text-sm text-emerald-400">Password updated. <Link className="text-[#ff8a43]" to="/login">Sign in</Link> with your new password.</p> : !challenge ? <p className="mt-5 text-sm"><Link className="text-[#ff8a43]" to="/forgot-password">Request a reset code</Link></p> : <><p className="mt-2 text-sm text-[#aeb0b5]">{token ? 'Choose a new password.' : `If your account exists, enter the code sent to ${state?.masked_email || 'your email'}.`}</p><form onSubmit={submit} className="mt-5 space-y-3">{!token ? <><label htmlFor="reset-code" className="block text-sm">Six-digit code</label><input id="reset-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full rounded-lg border border-[#3a3b40] bg-[#111214] p-3 text-center text-xl tracking-[.4em] text-white"/></> : <><label htmlFor="new-password" className="block text-sm">New password</label><input id="new-password" type={visible ? 'text' : 'password'} autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} className="w-full rounded-lg border border-[#3a3b40] bg-[#111214] p-3 text-white"/><p className="text-xs text-[#aeb0b5]">8–72 bytes required · {passwordFeedback(password)}</p><label htmlFor="confirm-password" className="block text-sm">Confirm password</label><input id="confirm-password" type={visible ? 'text' : 'password'} autoComplete="new-password" required value={confirm} onChange={event => setConfirm(event.target.value)} className="w-full rounded-lg border border-[#3a3b40] bg-[#111214] p-3 text-white"/><p className={`text-xs ${confirm && confirm !== password ? 'text-rose-300' : 'text-emerald-400'}`} aria-live="polite">{confirm ? confirm === password ? 'Passwords match' : 'Passwords do not match' : ''}</p><button type="button" onClick={() => setVisible(v => !v)} className="text-sm text-[#ff8a43]">{visible ? 'Hide passwords' : 'Show passwords'}</button></>}{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}<p className="text-xs text-[#aeb0b5]">{expires ? `Expires in ${Math.ceil(expires / 60)} min` : 'Expired. Request another code.'}</p><button disabled={busy || !expires || (!token ? code.length !== 6 : password !== confirm || password.length < 8 || new TextEncoder().encode(password).length > 72)} className="w-full rounded-lg bg-[#ff7043] p-3 font-semibold text-black disabled:opacity-50">{busy ? 'Please wait…' : token ? 'Update password' : 'Verify code'}</button></form>{!token && <button type="button" disabled={busy || resend > 0} onClick={resendCode} className="mt-4 text-sm text-[#ff8a43] disabled:text-[#aeb0b5]">{resend ? `Resend in ${resend}s` : 'Resend code'}</button>}</>}<p className="mt-5 text-sm"><Link className="text-[#ff8a43]" to="/login">Back to sign in</Link></p></AuthLayout>;
}
