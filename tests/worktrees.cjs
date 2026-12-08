const { mkdtemp, mkdir, writeFile, readFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const test = require('node:test');
const compiled = require(process.argv[2]);

test('nested worktrees isolate branches and preserve every worktree on dirty cleanup', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'nested-worktrees-'));
  const src = join(tmp, 'source'), data = join(tmp, 'data');
  const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' }).toString().trim();
  async function repo(dir) {
    await mkdir(dir, { recursive: true }); git(dir, 'init', '-b', 'main');
    git(dir, 'config', 'user.email', 'test@example.com'); git(dir, 'config', 'user.name', 'Test');
    await writeFile(join(dir, 'file'), 'base'); git(dir, 'add', 'file'); git(dir, 'commit', '-m', 'base');
  }
  await repo(src); await repo(join(src, 'front')); await repo(join(src, 'back'));
  const refs = { front: 'main', back: 'main' };
  const workspace = await compiled.provision(data, 'id', src, 'task', refs);
  assert.equal(await compiled.provision(data, 'id', src, 'task', refs), workspace);
  assert.equal(git(join(src, 'front'), 'branch', '--show-current'), 'main');
  assert.equal(git(join(workspace, 'front'), 'branch', '--show-current'), 'task');
  await writeFile(join(workspace, 'front', 'file'), 'changed');
  await assert.rejects(compiled.cleanup(data, 'id'));
  assert.equal(await readFile(join(workspace, 'front', 'file'), 'utf8'), 'changed');
  assert.equal(git(join(workspace, 'back'), 'branch', '--show-current'), 'task');
  git(join(workspace, 'front'), 'restore', 'file');
  await compiled.cleanup(data, 'id'); await compiled.cleanup(data, 'id');
});
