import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile, rename, unlink, rmdir, stat, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
type Item = { source: string; dest: string; base: string; branch: string };
type Journal = { version: 1; items: Item[] };
function paths(dataDir: string, key: string) {
  const id = createHash('sha256').update(key).digest('hex');
  const dir = join(dataDir, 'nested-worktrees', id);
  return { dir, journal: join(dir, 'journal.json'), workspace: join(dir, 'workspace') };
}
async function git(path: string, args: string[], signal?: AbortSignal) {
  try { return (await exec('git', ['-C', path, ...args], { signal, maxBuffer: 4 * 1024 * 1024 })).stdout.trim(); }
  catch (error: any) { throw new Error(error.stderr?.trim() || error.message); }
}
async function registered(item: Item) {
  const output = await git(item.source, ['worktree', 'list', '--porcelain', '-z']);
  return output.split('\0').includes(`worktree ${item.dest}`);
}
async function exists(path: string) { try { await stat(path); return true; } catch (e: any) { if (e.code === 'ENOENT') return false; throw e; } }
export async function provision(dataDir: string, key: string, source: string, branch: string, refs: Record<string, string>, signal?: AbortSignal) {
  const { dir, journal, workspace } = paths(dataDir, key);
  await mkdir(dir, { recursive: true });
  let state: Journal;
  if (await exists(journal)) {
    state = JSON.parse(await readFile(journal, 'utf8'));
    if (state.version !== 1 || state.items[0]?.source !== source || state.items[0]?.branch !== branch) throw new Error('Существующий журнал не соответствует запросу');
  } else {
    const items: Item[] = [{ source, dest: workspace, base: 'HEAD', branch }];
    for (const [name, base] of Object.entries(refs)) {
      if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) throw new Error('Недопустимое имя репозитория');
      const child = join(source, name);
      const metadata = await lstat(join(child, '.git'));
      if (!metadata.isDirectory() && !metadata.isFile()) throw new Error(`Не Git-репозиторий: ${child}`);
      items.push({ source: child, dest: join(workspace, name), base: `refs/heads/${base}`, branch });
    }
    for (const item of items) await git(item.source, ['rev-parse', '--verify', `${item.base}^{commit}`], signal);
    state = { version: 1, items };
    if (await exists(`${journal}.tmp`)) await unlink(`${journal}.tmp`);
    await writeFile(`${journal}.tmp`, JSON.stringify(state), { flag: 'wx' });
    await rename(`${journal}.tmp`, journal);
  }
  for (const item of state.items) {
    if (signal?.aborted) throw new Error('Создание отменено');
    if (await registered(item)) {
      const checkedOut = await git(item.dest, ['symbolic-ref', '--short', 'HEAD'], signal);
      if (checkedOut !== item.branch) throw new Error(`Неожиданная ветка в ${item.dest}`);
      continue;
    }
    if (await exists(item.dest)) throw new Error(`Путь уже существует: ${item.dest}`);
    await git(item.source, ['worktree', 'add', '-b', item.branch, '--', item.dest, item.base], signal);
  }
  return workspace;
}
export async function cleanup(dataDir: string, key: string) {
  const { dir, journal } = paths(dataDir, key);
  if (!(await exists(journal))) {
    if (await exists(`${journal}.tmp`)) await unlink(`${journal}.tmp`);
    if (await exists(dir)) await rmdir(dir);
    return;
  }
  const state: Journal = JSON.parse(await readFile(journal, 'utf8'));
  if (state.version !== 1 || !Array.isArray(state.items)) throw new Error('Повреждён журнал окружения');
  const reversed = [...state.items].reverse();
  for (const item of reversed) {
    if (await registered(item)) {
      const dirty = await git(item.dest, ['status', '--porcelain', '--untracked-files=all', '--ignored']);
      const lines = dirty.split('\n').filter(Boolean);
      const nestedNames = state.items.slice(1).map(child => child.dest.slice(item.dest.length + 1) + '/');
      const relevant = item === state.items[0] ? lines.filter(line => !nestedNames.some(name => line.slice(3).startsWith(name))) : lines;
      if (relevant.length) throw new Error(`Есть несохранённые или игнорируемые файлы в ${item.dest}; очистка остановлена`);
    } else if (await exists(item.dest)) throw new Error(`Незарегистрированный путь не удалён: ${item.dest}`);
  }
  for (const item of reversed) {
    if (await registered(item)) await git(item.source, ['worktree', 'remove', '--', item.dest]);
  }
  await unlink(journal); await rmdir(dir);
}
