import React, { useEffect, useState } from 'react';
import { Github, Link2, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { formatDashboardTimestamp } from '../utils/dashboardData';
import '../dashboard.css';

export function Connections() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState(null);
  const [available, setAvailable] = useState(null);
  const [sync, setSync] = useState(null);
  const [development, setDevelopment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const reload = async () => {
    const result = await api.connections.github();
    setStatus(result.data);
    const syncResult = await api.connections.syncStatus();
    setSync(syncResult.data);
    setDevelopment((await api.development.status().catch(() => ({ data: { available: false, repositories: [] } }))).data);
    return result.data;
  };
  useEffect(() => {
    let active = true;
    Promise.all([api.connections.github(), api.connections.syncStatus(), api.development.status().catch(() => ({ data: { available: false, repositories: [] } }))])
      .then(([result, syncResult, developmentResult]) => { if (active) { setStatus(result.data); setSync(syncResult.data); setDevelopment(developmentResult.data); } })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!sync?.repositories?.some(repo => repo.sync_status === 'running')) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const result = await api.connections.syncStatus();
        if (active) setSync(result.data);
      } catch (pollError) { if (active) setError(pollError.message); }
    }, 2500);
    return () => { active = false; clearInterval(timer); };
  }, [sync]);
  const act = async (name, work) => {
    setBusy(name); setError('');
    try { await work(); } catch (err) { setError(err.message); }
    finally { setBusy(''); }
  };
  const connect = () => act('connect', async () => {
    const result = await api.connections.start();
    const destination = new URL(result.data.authorization_url);
    if (destination.origin !== 'https://github.com') throw new Error('GitHub authorization URL was invalid.');
    window.location.assign(destination.toString());
  });
  const list = () => act('list', async () => { const result = await api.connections.repositories(); setAvailable(result.data); });
  const select = id => act(String(id), async () => { await api.connections.select(id); await reload(); });
  const remove = id => act(String(id), async () => { await api.connections.remove(id); await reload(); });
  const selectDevelopment = id => act(`dev-${id}`, async () => { await api.development.select(id); await reload(); });
  const removeDevelopment = id => act(`dev-${id}`, async () => { await api.development.remove(id); await reload(); });
  const disconnect = () => act('disconnect', async () => {
    if (!window.confirm('Disconnect GitHub and remove your selected repositories from SolveEmber?')) return;
    await api.connections.disconnect(); setAvailable(null); await reload();
  });
  const syncNow = id => act(`sync-${id}`, async () => {
    await api.connections.syncNow(id);
    const result = await api.connections.syncStatus();
    setSync(result.data);
  });
  const selected = new Set(status?.repositories?.map(item => Number(item.id)) ?? []);
  const selectedDevelopment = new Set(development?.repositories?.map(item => Number(item.id)) ?? []);
  const syncById = new Map(sync?.repositories?.map(item => [Number(item.id), item]) ?? []);
  return <div className="se-dashboard min-h-screen min-w-0 bg-ember-bg p-4 text-ember-text sm:p-7"><div className="mx-auto max-w-4xl space-y-5">
    <header><h1 className="text-3xl font-bold">Connected accounts</h1><p className="mt-2 text-sm text-ember-muted">Choose a repository and synchronize its LeetHub solution history when sync is available.</p></header>
    {params.get('github') === 'connected' && <p role="status" className="rounded-lg border border-emerald-600/40 bg-emerald-900/20 p-3 text-sm text-emerald-300">GitHub connected. Select an authorized LeetHub repository below.</p>}
    {params.get('github') === 'denied' && <p role="status" className="rounded-lg border border-ember-border p-3 text-sm">GitHub authorization was cancelled. No account was connected.</p>}
    {error && <p role="alert" className="rounded-lg border border-rose-700/40 bg-rose-900/20 p-3 text-sm text-rose-300">{error} <button type="button" onClick={() => act('reload', reload)} className="ml-2 underline">Retry</button></p>}
    {loading ? <p role="status" className="se-dash-card p-5">Loading connections…</p> : <section className="se-dash-card p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex gap-3"><Github className="text-ember-coral" size={28}/><div><h2 className="text-xl font-bold">GitHub</h2><p className="mt-1 text-sm text-ember-muted">{status?.connected ? `Connected as ${status.github_login}` : status?.configured ? 'Connect your GitHub account to select repositories.' : 'GitHub App is not configured yet.'}</p></div></div>{status?.connected ? <button type="button" disabled={Boolean(busy)} onClick={disconnect} className="rounded-lg border border-ember-border px-4 py-2 text-sm hover:border-rose-400 disabled:opacity-50">Disconnect</button> : <button type="button" disabled={!status?.configured || Boolean(busy)} onClick={connect} className="se-dash-cta rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">{busy === 'connect' ? 'Connecting…' : 'Connect GitHub'}</button>}</div>
      {status?.connected && <div className="mt-6 border-t border-ember-border pt-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Authorized repositories</h3><p className="text-xs text-ember-muted">Only repositories authorized through the GitHub App can be selected.</p></div><button type="button" disabled={Boolean(busy)} onClick={list} className="rounded-lg border border-ember-border px-3 py-2 text-sm hover:border-ember-coral disabled:opacity-50">{busy === 'list' ? 'Loading…' : 'Load repositories'}</button></div>
        {available && <ul className="mt-4 divide-y divide-ember-border">{available.length ? available.map(repo => <li key={repo.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0 break-all text-sm">{repo.full_name}{repo.private && <span className="ml-2 text-xs text-ember-muted">Private</span>}<span className="ml-2 text-xs text-ember-amber">{selected.has(Number(repo.id)) && selectedDevelopment.has(Number(repo.id)) ? 'Both' : selected.has(Number(repo.id)) ? 'LeetHub' : selectedDevelopment.has(Number(repo.id)) ? 'Development' : ''}</span></span><div className="flex flex-wrap gap-3">{selected.has(Number(repo.id)) ? <button type="button" disabled={Boolean(busy)} onClick={() => remove(repo.id)} className="text-xs text-ember-muted underline disabled:opacity-50">Remove LeetHub</button> : <button type="button" disabled={Boolean(busy)} onClick={() => select(repo.id)} className="rounded-md border border-ember-coral px-3 py-1.5 text-xs text-ember-coral disabled:opacity-50">Select LeetHub</button>}{development?.available && (selectedDevelopment.has(Number(repo.id)) ? <button type="button" disabled={Boolean(busy)} onClick={() => removeDevelopment(repo.id)} className="text-xs text-ember-muted underline disabled:opacity-50">Stop tracking development</button> : <button type="button" disabled={Boolean(busy)} onClick={() => selectDevelopment(repo.id)} className="rounded-md border border-purple-400 px-3 py-1.5 text-xs text-purple-300 disabled:opacity-50">Track development</button>)}</div></li>) : <li className="py-3 text-sm text-ember-muted">No repositories are authorized. Install the GitHub App on a repository in GitHub, then reload.</li>}</ul>}
        {!development?.available && <p className="mt-3 text-xs text-ember-muted">Development tracking will be available after migration 13 is applied.</p>}
        {status.repositories?.length > 0 && <div className="mt-4"><h3 className="text-sm font-semibold">Selected repositories</h3><ul className="mt-2 space-y-3">{status.repositories.map(repo => { const progress = syncById.get(Number(repo.id)); const running = progress?.sync_status === 'running'; return <li key={repo.id} className="rounded-lg border border-ember-border p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-3"><strong className="break-all">{repo.full_name}</strong><button type="button" disabled={!sync?.available || running || Boolean(busy)} onClick={() => syncNow(repo.id)} className="rounded-lg border border-ember-amber px-3 py-1.5 text-xs text-ember-amber disabled:cursor-not-allowed disabled:opacity-50">{running ? 'Syncing…' : progress?.sync_status === 'error' ? 'Retry sync' : 'Sync now'}</button></div><p className="mt-2 text-xs text-ember-muted">{!sync?.available ? 'Historical sync is waiting for its database migration.' : `${progress?.imported_problems ?? 0} imported problems · ${progress?.imported_attempts ?? 0} recorded solution commits`}{progress?.last_synced_at ? ` · Last synced ${formatDashboardTimestamp(progress.last_synced_at)}` : ''}</p>{running && <div role="status" className="mt-2 text-xs text-ember-amber">Processing {progress.sync_processed} of {progress.sync_total || '…'} candidate commits<div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ember-elevated"><div className="h-full bg-ember-amber" style={{ width: `${progress.sync_total ? Math.min(100,progress.sync_processed / progress.sync_total * 100) : 0}%` }}/></div></div>}{progress?.sync_status === 'error' && <p role="alert" className="mt-2 text-xs text-rose-300">{progress.sync_error || 'Synchronization failed. Retry when GitHub is available.'}</p>}</li>; })}</ul></div>}
      </div>}
    </section>}
    <section className="se-dash-card flex gap-3 p-5 sm:p-6"><ShieldCheck className="shrink-0 text-ember-amber" size={25}/><div><h2 className="text-lg font-bold">LeetCode through LeetHub</h2><p className="mt-1 text-sm text-ember-muted">Select a compatible repository, then start historical sync. Activity is based on GitHub commit timestamps, not official LeetCode submission records.</p></div></section>
    <section className="se-dash-card flex gap-3 p-5 sm:p-6"><Link2 className="shrink-0 text-ember-muted" size={25}/><div><h2 className="text-lg font-bold">GeeksforGeeks</h2><p className="mt-1 text-sm text-ember-muted">Coming soon. No GFG activity is connected or imported.</p></div></section>
  </div></div>;
}
