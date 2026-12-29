import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Link2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { passwordFeedback } from '../utils/authFeedback';
import { browserStorage, defaults, readPreferences, writePreferences } from '../utils/workspacePreferences';
import { formatDashboardTimestamp } from '../utils/dashboardData';
import '../dashboard.css';

const panel = 'rounded-xl border border-ember-border bg-ember-card p-4 sm:p-5';
const control = 'mt-1.5 w-full rounded-lg border border-ember-border bg-ember-elevated px-3 py-2 text-sm text-ember-text outline-none focus:border-ember-coral';
export const SettingsPage = () => {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name || '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [preferences, setPreferences] = useState(() => readPreferences(browserStorage()));
  const [storageError, setStorageError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const initials = user?.name?.trim().split(/\s+/).slice(0,2).map(part => part[0]?.toUpperCase()).join('') || '?';
  const saveName = async event => {
    event.preventDefault(); setError(''); setNotice('');
    const cleaned = name.trim();
    if (cleaned.length < 2 || cleaned.length > 100) { setError('Name must be 2–100 characters.'); return; }
    setSaving(true);
    try { await updateProfile(cleaned); setEditing(false); setNotice('Display name updated.'); }
    catch (failure) { setError(failure.message || 'Could not update your name.'); }
    finally { setSaving(false); }
  };
  const setPreference = change => {
    const next = { ...preferences, ...change };
    setPreferences(next);
    setStorageError(writePreferences(browserStorage(), change) ? '' : 'Browser storage is unavailable. This setting may not persist.');
  };
  const restore = () => setPreference({ fontSize: defaults.fontSize, tabSize: defaults.tabSize, wordWrap: defaults.wordWrap });
  const signOut = async () => { setError(''); try { await logout(); navigate('/'); } catch { setError('Could not sign out. Please try again.'); } };
  const changePassword = async event => {
    event.preventDefault(); setPasswordError(''); setPasswordNotice('');
    if (newPassword !== confirmPassword) { setPasswordError('Passwords do not match.'); return; }
    if (newPassword.length < 8 || new TextEncoder().encode(newPassword).length > 72) { setPasswordError('Password must be 8–72 bytes.'); return; }
    if (currentPassword === newPassword) { setPasswordError('Choose a different new password.'); return; }
    setPasswordSaving(true);
    try {
      await api.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setVisiblePasswords({});
      setPasswordNotice('Password changed. Other sessions have been signed out.');
    } catch (failure) { setPasswordError(failure.message || 'Could not change password.'); }
    finally { setPasswordSaving(false); }
  };
  const passwordField = (id, title, value, setter, autocomplete) => <div><label htmlFor={id} className="text-sm">{title}</label><div className="relative"><input id={id} type={visiblePasswords[id] ? 'text' : 'password'} autoComplete={autocomplete} required value={value} onChange={event => setter(event.target.value)} className={`${control} pr-11`}/><button type="button" onClick={() => setVisiblePasswords(current => ({...current,[id]:!current[id]}))} className="absolute right-2 top-3 rounded p-1.5 text-ember-muted hover:text-white" aria-label={`${visiblePasswords[id] ? 'Hide' : 'Show'} ${title.toLowerCase()}`}>{visiblePasswords[id] ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></div>;
  return <div className="min-h-screen bg-ember-bg px-4 py-6 text-ember-text sm:px-6 lg:px-8"><div className="mx-auto max-w-4xl space-y-4"><header><h1 className="text-2xl font-bold sm:text-3xl">Settings</h1><p className="mt-1 text-sm text-ember-muted">Manage your SolveEmber account and editor.</p></header>
    {(notice || error) && <p role={error ? 'alert' : 'status'} className={`rounded-lg border p-3 text-sm ${error ? 'border-rose-500/30 text-rose-300' : 'border-emerald-500/30 text-emerald-300'}`}>{error || notice}</p>}
    <section className={panel}><h2 className="font-semibold">Profile</h2><div className="mt-4 flex items-center gap-3"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ember-coral font-bold text-ember-bg" aria-label="Profile initials">{initials}</span><div className="min-w-0"><p className="font-medium">{user?.name}</p><p className="break-all text-sm text-ember-muted">{user?.email}</p></div></div>{user?.created_at && <p className="mt-3 text-xs text-ember-muted">Account created {formatDashboardTimestamp(user.created_at)}</p>}
      {editing ? <form onSubmit={saveName} className="mt-4 max-w-md"><label htmlFor="display-name" className="text-sm">Display name</label><input id="display-name" value={name} maxLength={100} onChange={event => setName(event.target.value)} autoComplete="name" className={control}/><div className="mt-3 flex gap-2"><button type="submit" disabled={saving} className="rounded-lg bg-ember-coral px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button><button type="button" onClick={() => { setName(user?.name || ''); setEditing(false); setError(''); }} className="rounded-lg border border-ember-border px-4 py-2 text-sm">Cancel</button></div></form> : <button type="button" onClick={() => { setName(user?.name || ''); setEditing(true); setNotice(''); }} className="mt-4 rounded-lg border border-ember-border px-3 py-2 text-sm text-ember-coral hover:bg-ember-elevated">Edit display name</button>}
    </section>
    <section className={panel}><h2 className="font-semibold">Change Password</h2><p className="mt-1 text-xs text-ember-muted">Changing your password signs out other sessions.</p>{passwordError && <p role="alert" className="mt-3 text-sm text-rose-300">{passwordError}</p>}{passwordNotice && <p role="status" className="mt-3 text-sm text-emerald-300">{passwordNotice}</p>}<form onSubmit={changePassword} className="mt-4 max-w-md space-y-3">{passwordField('current-password','Current password',currentPassword,setCurrentPassword,'current-password')}{passwordField('new-password','New password',newPassword,setNewPassword,'new-password')}{newPassword && <p className="text-xs text-ember-muted">{passwordFeedback(newPassword)}</p>}{passwordField('confirm-password','Confirm new password',confirmPassword,setConfirmPassword,'new-password')}{confirmPassword && <p aria-live="polite" className={`text-xs ${confirmPassword === newPassword ? 'text-emerald-300' : 'text-rose-300'}`}>{confirmPassword === newPassword ? 'Passwords match' : 'Passwords do not match'}</p>}<button type="submit" disabled={passwordSaving} className="rounded-lg bg-ember-coral px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{passwordSaving ? 'Updating…' : 'Update password'}</button></form></section>
    <section className={panel}><h2 className="font-semibold">Editor preferences</h2><p className="mt-1 text-xs text-ember-muted">These settings apply to Monaco and leave drafts and panel sizes untouched.</p><div className="mt-4 grid gap-4 sm:grid-cols-3"><label className="text-sm">Font size: {preferences.fontSize}px<input type="range" min="12" max="24" value={preferences.fontSize} onChange={event => setPreference({fontSize:Number(event.target.value)})} className="mt-3 w-full accent-[#ff7043]"/></label><label className="text-sm">Indentation<select value={preferences.tabSize} onChange={event => setPreference({tabSize:Number(event.target.value)})} className={control}>{[2,4,8].map(size => <option key={size} value={size}>{size} spaces</option>)}</select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={preferences.wordWrap} onChange={event => setPreference({wordWrap:event.target.checked})} className="accent-[#ff7043]"/>Word wrap</label></div><button type="button" onClick={restore} className="mt-4 text-sm text-ember-coral hover:underline">Restore editor defaults</button>{storageError && <p role="alert" className="mt-2 text-xs text-amber-300">{storageError}</p>}</section>
    <section className={`${panel} flex flex-wrap items-center justify-between gap-3`}><div><h2 className="font-semibold">Connected accounts</h2><p className="mt-1 text-sm text-ember-muted">View GitHub and LeetHub connection status.</p></div><Link to="/settings/connections" className="inline-flex items-center gap-2 rounded-lg border border-ember-border px-3 py-2 text-sm text-ember-coral hover:bg-ember-elevated"><Link2 size={16}/> Manage connections</Link></section>
    <button type="button" onClick={signOut} className="inline-flex items-center gap-2 rounded-lg border border-ember-border px-4 py-2 text-sm text-ember-text hover:border-ember-coral"><LogOut size={16}/> Sign out</button>
  </div></div>;
};
