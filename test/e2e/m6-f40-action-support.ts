import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { EnvService, ToolchainService } from '@stainlex/core';
import { ToolchainKind } from '@stainlex/writer-kit';

import type { IPullRequestEvent } from '../../apps/action/src/interfaces/i-pull-request-event.js';
import type { IPushEvent } from '../../apps/action/src/interfaces/i-push-event.js';
import type { IWorkflowRunEvent } from '../../apps/action/src/interfaces/i-workflow-run-event.js';
import { checkToolchainPackages } from '../../apps/action/tools/check-toolchain.mjs';
import { replaceOnce } from '../support/replace-once.mjs';
import { buildTreeManifest } from '../support/tree-manifest.mts';
import { offlineInstallEnvironment, repositoryRoot } from './e2e-support.js';
import type { IF40ActionRun } from './interfaces/i-f40-action-run.js';
import type { IF40Workspace } from './interfaces/i-f40-workspace.js';

/**
 * What the F40 acceptance (M6 task 596) builds on: the released action, the toolchain it is pointed
 * at, the API repository with one branch per pull request, and the SDK repository the merge pushes
 * to. Every directory is under one `mkdtemp` root in the operating system's temporary directory, so
 * no `node_modules` of this checkout sits above the released action.
 */

/** The branch of the pull request that adds one endpoint, `delete /cards/{card_id}`. */
export const addEndpointBranch = 'add-endpoint';

/** The branch of the pull request that introduces a Warning: a query parameter with no schema. */
export const warningBranch = 'add-warning';

/** The fixed identity of every fixture commit, and no system git configuration. */
const fixtureGitEnvironment: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'stainlex fixture',
  GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
  GIT_COMMITTER_NAME: 'stainlex fixture',
  GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  GIT_CONFIG_NOSYSTEM: '1',
};

/**
 * The prefixes of the variables a released run never inherits from this process: a runner's own
 * `GITHUB_*` and `INPUT_*` (CI runs this suite on one), GitLab's, a `NODE_PATH` that a pnpm launcher
 * sets (it would reach this checkout's packages), and the toolchain variables, which each run names.
 */
const strippedVariablePrefixes = ['INPUT_', 'GITHUB_', 'GITLAB_', 'CI_', 'NODE_PATH', 'STAINLEX_'];

/** How long one released run may take before it is killed and the test fails. */
const runTimeoutMs = 240_000;

/**
 * Runs git in a repository with the fixture identity, line endings kept as they are.
 *
 * @returns its standard output, trimmed.
 * @throws Error with its output when it fails.
 */
export function git(cwd: string, args: readonly string[]): string {
  const outcome = spawnSync('git', ['-c', 'core.autocrlf=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: new EnvService().resolveChildEnvironment(fixtureGitEnvironment),
  });
  if (outcome.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed:\n${outcome.stdout}${outcome.stderr}`);
  }
  return outcome.stdout.trim();
}

/**
 * Lists a tree's files with their SHA-256, `.git` left out.
 *
 * @returns `<path> <hash>` lines, sorted.
 */
export function listFileHashes(root: string): string[] {
  return Object.entries(buildTreeManifest(root).files)
    .filter(([path]) => !path.startsWith('.git/'))
    .map(([path, hash]) => `${path} ${hash}`);
}

/**
 * Publishes the built `apps/action/dist` as a release would (carry 2): its contents committed as the
 * root of a ref, so `uses: <owner>/<repository>/<mode>@<ref>` finds `<mode>/action.yml`, then
 * cloned at depth 1 as a runner checks an action out.
 *
 * @returns the clone.
 */
function publishReleasedAction(root: string): string {
  const release = join(root, 'release-source');
  cpSync(join(repositoryRoot, 'apps/action/dist'), release, { recursive: true });
  git(release, ['init', '--quiet', '--initial-branch=release']);
  git(release, ['add', '--all']);
  git(release, ['commit', '--quiet', '-m', 'release']);
  const action = join(root, 'action');
  git(root, ['clone', '--quiet', '--depth', '1', pathToFileURL(release).href, action]);
  return action;
}

/**
 * Links this checkout's installed copies of the check toolchain packages into one `node_modules`
 * directory, as the generated workflows' `npm install --prefix` lays them out on a runner. Offline,
 * linking stands in for that install.
 *
 * @param omitted - packages left out, for a negative control.
 * @returns the directory.
 */
export function linkToolchain(root: string, omitted: readonly string[] = []): string {
  const toolchain = mkdtempSync(join(root, 'toolchain-'));
  const modules = join(toolchain, 'node_modules');
  for (const name of checkToolchainPackages.filter((candidate) => !omitted.includes(candidate))) {
    const link = join(modules, name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(realpathSync(join(repositoryRoot, 'node_modules', name)), link, 'junction');
  }
  return modules;
}

/** Copies the readme fixture with LF line endings, so every edit below applies byte for byte. */
function copyReadmeFixture(api: string): void {
  cpSync(join(repositoryRoot, 'test/fixtures/readme'), api, { recursive: true });
  for (const file of ['openapi.yml', 'stainless.yml', '.stainless/workspace.json']) {
    const path = join(api, file);
    writeFileSync(path, readFileSync(path, 'utf8').replaceAll('\r\n', '\n'));
  }
}

/** Edits one file of the API repository with an exact, single replacement. */
function editOnce(api: string, file: string, search: string, replacement: string): void {
  const path = join(api, file);
  writeFileSync(path, replaceOnce(readFileSync(path, 'utf8'), search, replacement));
}

/** Commits a branch off `main` with an edit, and returns to `main`. */
function commitBranch(api: string, branch: string, edit: () => void): void {
  git(api, ['checkout', '--quiet', '-b', branch, 'main']);
  edit();
  git(api, ['commit', '--quiet', '--all', '-m', branch]);
  git(api, ['checkout', '--quiet', 'main']);
}

/** Creates the API repository: the base on `main`, and one branch per pull request. */
function createApiRepository(root: string): string {
  const api = join(root, 'api');
  copyReadmeFixture(api);
  editOnce(
    api,
    'stainless.yml',
    '    package_name: acme\n',
    '    package_name: acme\n    production_repo: acme/acme-sdk#main\n',
  );
  writeFileSync(join(api, '.gitignore'), 'out/\n');
  git(api, ['init', '--quiet', '--initial-branch=main']);
  git(api, ['add', '--all']);
  git(api, ['commit', '--quiet', '-m', 'base']);
  commitBranch(api, addEndpointBranch, () => {
    editOnce(
      api,
      'openapi.yml',
      '  /messages:\n',
      "    delete:\n      parameters:\n        - { name: card_id, in: path, required: true, schema: { type: string } }\n      responses:\n        '200':\n          description: The deleted card.\n          content:\n            application/json:\n              schema: { $ref: '#/components/schemas/Card' }\n  /messages:\n",
    );
    editOnce(
      api,
      'stainless.yml',
      '      replace: put /cards/{card_id}\n',
      '      replace: put /cards/{card_id}\n      delete: delete /cards/{card_id}\n',
    );
  });
  commitBranch(api, warningBranch, () => {
    const parameter = '        - { name: starting_after, in: query, schema: { type: string } }\n';
    editOnce(api, 'openapi.yml', parameter, `${parameter}        - { name: tag, in: query }\n`);
  });
  return api;
}

/**
 * Creates the bare SDK repository and its clone at the TypeScript output path, with custom code on
 * `next` that the merge must keep, as the merge mode acceptance spec does.
 *
 * @returns the bare repository.
 */
function createSdkRepository(root: string, api: string): string {
  const remote = join(root, 'remotes', 'acme', 'acme-sdk.git');
  mkdirSync(remote, { recursive: true });
  git(remote, ['init', '--quiet', '--bare', '--initial-branch=main']);
  const clone = join(api, 'out', 'typescript');
  mkdirSync(clone, { recursive: true });
  git(clone, ['init', '--quiet', '--initial-branch=main']);
  writeFileSync(join(clone, 'README.md'), '# acme\n');
  git(clone, ['add', '--all']);
  git(clone, ['commit', '--quiet', '-m', 'first']);
  git(clone, ['branch', 'generated']);
  writeFileSync(join(clone, 'custom.ts'), 'export const custom = 1;\n');
  git(clone, ['add', '--all']);
  git(clone, ['commit', '--quiet', '-m', 'custom code']);
  git(clone, ['branch', 'next']);
  git(clone, ['remote', 'add', 'origin', remote]);
  git(clone, ['push', '--quiet', 'origin', 'main', 'generated', 'next']);
  return remote;
}

/**
 * Builds everything the acceptance runs against, under a fresh temporary root.
 *
 * @returns the workspace.
 */
export function prepareF40Workspace(): IF40Workspace {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-f40-'));
  const api = createApiRepository(root);
  return {
    root,
    action: publishReleasedAction(root),
    toolchain: linkToolchain(root),
    api,
    sdkRemote: createSdkRepository(root, api),
  };
}

/**
 * Writes an event payload as a runner does, and returns its path.
 *
 * @param payload - the event, in the action's own types of the pinned REST description's shapes.
 */
export function writeEvent(
  root: string,
  name: string,
  payload: IPullRequestEvent | IWorkflowRunEvent | IPushEvent,
): string {
  const path = join(mkdtempSync(join(root, `${name}-`)), 'event.json');
  writeFileSync(path, JSON.stringify(payload));
  return path;
}

/**
 * The environment of a released run: this process's, minus everything a runner or a pnpm launcher
 * sets, plus the offline install variables, the fixture identity and the run's own variables.
 */
function resolveRunEnvironment(variables: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  const inherited = Object.entries(new EnvService().resolveProcessEnvironment()).filter(
    ([name]) => !strippedVariablePrefixes.some((prefix) => name.toUpperCase().startsWith(prefix)),
  );
  return {
    ...Object.fromEntries(inherited),
    ...offlineInstallEnvironment,
    ...fixtureGitEnvironment,
    ...variables,
  };
}

/**
 * Runs one sub-action of the released action as a runner does: `node <mode>/index.mjs`, from the
 * checkout, with its inputs as `INPUT_*` variables. Asynchronous, so the scripted forge in this
 * process keeps answering while it runs.
 *
 * @param mode - the sub-action's directory, such as `preview`.
 * @param variables - the run's variables: inputs, the runner's `GITHUB_*` and the toolchain.
 * @returns how it ended.
 */
export function runReleasedMode(
  workspace: IF40Workspace,
  mode: string,
  variables: Readonly<Record<string, string>>,
): Promise<IF40ActionRun> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(workspace.action, mode, 'index.mjs')], {
      cwd: workspace.api,
      env: resolveRunEnvironment(variables),
      timeout: runTimeoutMs,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
    child.once('error', reject);
    child.once('close', (exitCode) => {
      resolve({ exitCode, stdout, stderr });
    });
  });
}

/**
 * Installs a packed SDK into a scratch project with the npm bundled with this Node, offline from npm's
 * cache, as a person follows the comment's install line.
 *
 * @param tarball - the artefact the comment names, inside the preview's output directory.
 * @returns how npm ended, with the installed package's `package.json` as its output once it did.
 */
export function installTarball(root: string, tarball: string): IF40ActionRun {
  const consumer = mkdtempSync(join(root, 'consumer-'));
  writeFileSync(join(consumer, 'package.json'), '{"name":"consumer","private":true}\n');
  const toolchain = new ToolchainService(new EnvService());
  const outcome = spawnSync(
    toolchain.resolve(ToolchainKind.nodePackage),
    [
      toolchain.resolve(ToolchainKind.npm),
      'install',
      tarball,
      '--offline',
      '--no-audit',
      '--no-fund',
    ],
    {
      cwd: consumer,
      encoding: 'utf8',
      env: resolveRunEnvironment({ npm_config_cache: join(root, 'npm-cache') }),
    },
  );
  const manifest = join(consumer, 'node_modules', 'acme', 'package.json');
  return {
    exitCode: outcome.status,
    stdout: outcome.status === 0 ? readFileSync(manifest, 'utf8') : '',
    stderr: `${outcome.stdout}${outcome.stderr}`,
  };
}
