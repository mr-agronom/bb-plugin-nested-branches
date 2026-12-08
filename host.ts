import { experimental_defineHostEntry } from '@get-bb/plugin-sdk';
import { execFile } from 'node:child_process';
import { readdir, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { hostContract } from './contract';
import { provision, cleanup } from './worktrees';
const run = promisify(execFile);
async function git(path: string, args: string[]) {
  try { return (await run('git', ['-C', path, ...args], { maxBuffer: 1024 * 1024 })).stdout.trim(); }
  catch (error: any) { throw new Error(error.stderr?.trim() || error.message); }
}
async function repos(root: string) {
  const entries = await readdir(root, { withFileTypes: true });
  const found = await Promise.all(entries.filter(e => e.isDirectory() && !e.name.startsWith('.')).map(async e => {
    const path = join(root, e.name);
    try { await lstat(join(path, '.git')); return { path, label: e.name }; } catch (error: any) { if (error.code === 'ENOENT') return null; throw error; }
  }));
  return found.filter((entry): entry is { path: string; label: string } => entry !== null);
}
export default experimental_defineHostEntry({ contract: hostContract, handlers: {
  createWorktrees: async ({ key, source, branch, refs }, context) => ({ path: await provision(context.experimental_paths.dataDir, key, source, branch, refs, context.signal) }),
  removeWorktrees: async ({ key }, context) => { await cleanup(context.experimental_paths.dataDir, key); return { ok: true as const }; },
  list: async ({ root }) => ({ repos: await Promise.all((await repos(root)).map(async (repo) => ({ ...repo,
    current: await git(repo.path, ['rev-parse', '--abbrev-ref', 'HEAD']),
    branches: (await git(repo.path, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/'])).split('\n').filter(Boolean),
  }))) }),
  switch: async ({ root, path, branch }) => {
    if (!(await repos(root)).some(repo => repo.path === path)) throw new Error('Репозиторий не найден в окружении');
    const branches = (await git(path, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/'])).split('\n');
    if (!branches.includes(branch)) throw new Error('Ветка не найдена');
    await git(path, ['switch', '--', branch]);
    return { ok: true as const };
  },
}});
