import type { BbPluginApi } from '@get-bb/plugin-sdk';
import { z } from 'zod';
import { hostContract, rpcContract, worktreeInputs, type Target } from './contract';
export default function plugin(bb: BbPluginApi) {
  const host = bb.hosts.experimental_client({ contract: hostContract });
  async function context(target: Target) {
    if (target.kind === 'environment') {
      const environment = await bb.sdk.environments.get({ environmentId: target.environmentId });
      if (!environment.path) throw new Error('Путь окружения недоступен');
      return { hostId: environment.hostId, root: environment.path };
    }
    const project = await bb.sdk.projects.get({ projectId: target.projectId });
    const sources = project.sources.filter(source => target.hostId === null || source.hostId === target.hostId);
    const source = sources.find(item => item.isDefault) ?? (sources.length === 1 ? sources[0] : undefined);
    if (!source) throw new Error('Не найден путь проекта на выбранной машине');
    return { hostId: source.hostId, root: source.path };
  }
  bb.experimental_environments.register({
    apiVersion: 2,
    id: 'nested-checkout',
    displayName: 'Multi project checkout',
    description: 'Работа в папке проекта с переключением веток вложенных репозиториев.',
    icon: 'Folder',
    requires: { projectCheckout: true },
    inputs: z.object({}).default({}),
    locate({ projectCheckout }) {
      return { path: projectCheckout.path, reuse: true };
    },
    async create({ projectCheckout }) {
      return { status: 'created', path: projectCheckout.path, ownsPath: false };
    },
    async remove() {
      return { status: 'removed' };
    },
  });
  bb.experimental_environments.register({
    apiVersion: 2,
    id: 'nested-worktrees',
    displayName: 'Multi worktree project checkout',
    description: 'Изолированные worktree для проекта и вложенных репозиториев.',
    icon: 'FolderGit',
    requires: { gitCheckout: true },
    inputs: worktreeInputs,
    async create({ host: machine, projectCheckout, inputs, pathKey, branchName, signal, report }) {
      report.step('Создание worktree');
      const branch = await branchName();
      const result = await host.call('createWorktrees', { key: pathKey, source: projectCheckout.path, branch, refs: inputs.refs }, { hostId: machine.id, signal });
      return { status: 'created', path: result.path, ownsPath: true };
    },
    async remove({ hostId, pathKey, signal }) {
      if (!hostId) return { status: 'failed', message: 'Машина окружения недоступна' };
      try { await host.call('removeWorktrees', { key: pathKey }, { hostId, signal }); return { status: 'removed' }; }
      catch (error) { return { status: 'failed', message: error instanceof Error ? error.message : String(error) }; }
    },
  });
  bb.rpc.register(rpcContract, {
    list: async ({ target }) => { const { hostId, root } = await context(target); return host.call('list', { root }, { hostId }); },
    switch: async ({ target, path, branch }) => { const { hostId, root } = await context(target); return host.call('switch', { root, path, branch }, { hostId }); },
  });
}
