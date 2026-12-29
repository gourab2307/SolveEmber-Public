import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { api } from '../services/api';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await api.auth.startPasswordReset(email); navigate('/reset-password', { state: result.data, replace: true }); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <AuthLayout><h1 className="text-2xl font-bold text-white">Forgot password?</h1><p className="mt-2 text-sm text-[#aeb0b5]">If an account exists, we’ll send a reset code.</p><form onSubmit={submit} className="mt-5 space-y-4"><label htmlFor="recovery-email" className="block text-sm">Email address</label><input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} className="w-full rounded-lg border border-[#3a3b40] bg-[#111214] p-3 text-white"/>{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-[#ff7043] p-3 font-semibold text-black disabled:opacity-50">{busy ? 'Sending…' : 'Send reset code'}</button></form><Link className="mt-5 inline-block text-sm text-[#ff8a43]" to="/login">Back to sign in</Link></AuthLayout>;
}
