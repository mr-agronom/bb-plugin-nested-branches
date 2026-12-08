# Nested Branches for BB

[Русский](#русский) · [English](#english)

## Русский

Плагин BB для проектов, в которых несколько независимых Git-репозиториев лежат непосредственно внутри одной папки. Он показывает текущие локальные ветки вложенных репозиториев и позволяет их переключать в интерфейсе BB.

### Режимы окружения

- **Multi project checkout** — работает в существующей папке проекта. Переключение ветки меняет исходную рабочую копию соответствующего репозитория.
- **Multi worktree project checkout** — создаёт отдельный Git Worktree для основного и каждого выбранного вложенного репозитория. Для вложенных репозиториев можно выбрать базовые локальные ветки. Плагин создаёт ветку окружения от каждой выбранной базы; основной репозиторий создаётся от текущего `HEAD` исходного проекта. Исходные рабочие копии не переключаются.

BB не позволяет разным провайдерам одновременно использовать один и тот же путь. Если папка уже занята окружением Project checkout, используйте существующее окружение или освободите его перед созданием Multi project checkout.

### Установка и использование

```bash
npm install --include=dev
bb plugin build
bb plugin install .
```

При создании треда выберите нужный режим окружения. Плагин обнаруживает Git-репозитории, расположенные на один уровень ниже папки проекта. В переключателях доступны локальные ветки; ошибки Git показываются в интерфейсе. Переключение может быть отклонено, например если ветка уже используется другим Worktree или изменения мешают переключению.

Worktree хранятся в каталоге данных плагина на выбранной машине. Неотслеживаемые файлы из исходных репозиториев не копируются. Очистка отказывается удалять окружение, если в одном из Worktree есть изменённые, неотслеживаемые или игнорируемые файлы. Ветки после удаления Worktree сохраняются. Удалённое окружение автоматически не восстанавливается. Удаляйте окружения через BB; не удаляйте плагин или его данные, пока существуют его Worktree.

## English

A BB plugin for projects containing independent Git repositories directly inside the project directory. It displays their current local branches and lets you switch branches in the BB interface.

### Environment providers

- **Multi project checkout** uses the existing project directory. Switching a branch changes the corresponding original working copy.
- **Multi worktree project checkout** creates separate Git worktrees for the main project and each selected nested repository. Choose local base branches for the nested repositories. The plugin creates a new environment branch from each selected base; the main project starts at the source checkout's current `HEAD`. The original working copies are not switched.

BB does not allow different providers to use the same path simultaneously. If Project checkout already owns the path, use that existing environment or release it before creating a Multi project checkout environment.

### Install and use

```bash
npm install --include=dev
bb plugin build
bb plugin install .
```

Choose an environment provider when creating a thread. The plugin discovers Git repositories one directory below the project root. The branch selectors show local branches and report Git errors. A switch can be rejected, for example when the branch is already checked out in another worktree or local changes would be overwritten.

Worktrees are stored in the plugin's data directory on the selected machine. Untracked files are not copied from the original repositories. Cleanup refuses to remove an environment if any worktree has modified, untracked, or ignored files. Branches remain after their worktrees are removed. Deleted environments are not automatically restored. Remove environments through BB; do not uninstall the plugin or delete its data while its worktrees exist.

### Development / Разработка

```bash
npx tsc --noEmit
npx tsc --noEmit --strict --skipLibCheck --target es2022 --module esnext --moduleResolution bundler --types node host.ts worktrees.ts contract.ts
bb plugin build
npx tsc worktrees.ts --outDir /tmp/nested-wt-compiled --target es2022 --module commonjs --skipLibCheck --types node
node tests/worktrees.cjs /tmp/nested-wt-compiled/worktrees.js
```
