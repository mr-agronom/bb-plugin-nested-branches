import { useCallback, useEffect, useState } from 'react';
import { definePluginApp, useComposer, useRpc } from '@get-bb/plugin-sdk/app';
import type { PluginEnvironmentProviderInputsProps } from '@get-bb/plugin-sdk';
import type { rpcContract, Target } from './contract';

type Repo = { path: string; label: string; current: string; branches: string[] };
function Branches({ target, compact = false }: { target: Target | null; compact?: boolean }) {
  const rpc = useRpc<typeof rpcContract>();
  const [repos, setRepos] = useState<Repo[]>([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const key = JSON.stringify(target);
  const refresh = useCallback(async () => {
    const current: Target | null = JSON.parse(key);
    if (!current) return;
    try { const result = await rpc.call('list', { target: current }); setRepos(result.repos); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, [rpc, key]);
  useEffect(() => { setRepos([]); setError(''); void refresh(); const onFocus = () => void refresh(); window.addEventListener('focus', onFocus); return () => window.removeEventListener('focus', onFocus); }, [refresh]);
  async function change(path: string, branch: string) {
    if (!target) return;
    setPending(true);
    try { await rpc.call('switch', { target, path, branch }); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setPending(false); }
  }
  if (!repos.length && !error) return null;
  return <div className={compact ? "" : "rounded-lg border border-border bg-card px-3 py-2"}>{!compact && <div className="mb-1 text-xs font-medium text-muted-foreground">Ветки вложенных проектов</div>}<span className="flex flex-wrap items-center gap-2 text-xs">{repos.map(repo => <label key={repo.path} className="flex items-center gap-1">{repo.label}: <select aria-label={`Ветка ${repo.label}`} className="max-w-40 rounded border border-border bg-background text-foreground" disabled={pending} value={repo.current} onFocus={() => void refresh()} onChange={e => void change(repo.path, e.target.value)}>{!repo.branches.includes(repo.current) && <option value={repo.current}>{repo.current}</option>}{repo.branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}</select></label>)}{error && <span role="alert" className="text-destructive" title={error}>{error}</span>}</span></div>;
}
function ThreadBranches() {
  const composer = useComposer();
  if (composer.scope.kind !== 'thread' || !composer.scope.environmentId) return null;
  return <Branches target={{ kind: 'environment', environmentId: composer.scope.environmentId }} />;
}
function NewThreadBranches() {
  const composer = useComposer();
  if (composer.scope.kind !== 'new-thread') return null;
  const projectId = composer.scope.projectId;
  const selection = composer.selection?.environment;
  let target: Target | null = null;
  if (selection?.type === 'reuse') target = { kind:'environment', environmentId:selection.environmentId };
  if (projectId && selection?.type === 'provider' && selection.environmentProviderId === 'project-checkout' && selection.machine?.type !== 'new' && !(selection.inputs && typeof selection.inputs === 'object' && !Array.isArray(selection.inputs) && 'path' in selection.inputs)) {
    target = { kind:'checkout', projectId, hostId:selection.machine?.hostId ?? null };
  }
  if (!target) return null;
  return <Branches target={target} />;
}

function CheckoutInputs({ projectId, target }: PluginEnvironmentProviderInputsProps) {
  if (!projectId || target.kind !== 'existing-host') return null;
  return <Branches compact target={{ kind: 'checkout', projectId, hostId: target.hostId }} />;
}

function WorktreeInputs({ projectId, target, value, onChange }: PluginEnvironmentProviderInputsProps) {
  const rpc = useRpc<typeof rpcContract>();
  const [repos, setRepos] = useState<Repo[]>([]);
  const [error, setError] = useState('');
  const hostId = target.kind === 'existing-host' ? target.hostId : null;
  useEffect(() => {
    let active = true;
    if (!projectId || !hostId) { setRepos([]); onChange({ status: 'blocked', reason: 'Выберите проект и существующую машину' }); return; }
    onChange({ status: 'blocked', reason: 'Загрузка веток' });
    rpc.call('list', { target: { kind: 'checkout', projectId, hostId } }).then(result => {
      if (!active) return;
      const choices = result.repos.filter(repo => repo.branches.length > 0);
      setRepos(choices);
      if (!choices.length) { onChange({ status: 'blocked', reason: 'Вложенные репозитории не найдены' }); return; }
      const refs = Object.fromEntries(choices.map(repo => [repo.label, repo.branches.includes(repo.current) ? repo.current : repo.branches[0]]));
      onChange({ status: 'ready', value: { refs } });
      setError('');
    }).catch(e => { if (active) { const message = e instanceof Error ? e.message : String(e); setError(message); onChange({ status: 'blocked', reason: message }); } });
    return () => { active = false; };
  }, [projectId, hostId, rpc]);
  const refs = value && typeof value === 'object' && !Array.isArray(value) && value.refs && typeof value.refs === 'object' && !Array.isArray(value.refs) ? value.refs : {};
  return <div className="flex flex-wrap items-center gap-2 text-xs">{repos.map(repo => <label key={repo.path}>{repo.label}: <select aria-label={`Базовая ветка ${repo.label}`} className="rounded border border-border bg-background text-foreground" value={typeof refs[repo.label] === 'string' ? refs[repo.label] as string : repo.current} onChange={event => onChange({ status:'ready', value:{ refs:{ ...refs, [repo.label]:event.target.value } } })}>{repo.branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}</select></label>)}{error && <span role="alert">{error}</span>}</div>;
}

export default definePluginApp(app => {
  app.slots.experimental_environmentProviderInputs({ environmentProviderId: 'nested-worktrees', component: WorktreeInputs });
  app.slots.experimental_environmentProviderInputs({ environmentProviderId: 'nested-checkout', component: CheckoutInputs });
  app.composer.customize({ id:'thread-branches', scopes:['thread'], banners:[{ id:'branches', chrome:'bare', component:ThreadBranches }] });
  app.composer.customize({ id:'new-branches', scopes:['new-thread'], banners:[{ id:'branches', chrome:'bare', component:NewThreadBranches }] });
});
