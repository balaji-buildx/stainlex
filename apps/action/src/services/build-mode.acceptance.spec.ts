import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createStainlexCore,
  EnvService,
  type IBuildOutcome,
  type IBuildRequest,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startScriptedGithubApi } from '../../../../test/support/scripted-github-api.mjs';
import { startScriptedGitlabApi } from '../../../../test/support/scripted-gitlab-api.mjs';
import { replaceOnce } from '../../../../test/support/replace-once.mjs';
import { eventPathVariable } from '../constants/build-mode.constant.js';
import {
  gitlabApiUrlVariable,
  gitlabProjectPathVariable,
} from '../constants/gitlab-ci.constant.js';
import {
  apiUrlVariable,
  repositoryVariable,
  tokenVariable,
} from '../constants/sync-mode.constant.js';
import { ActionExitCode } from '../enums/action-exit-code.enum.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { ActionInputService } from './action-input.service.js';
import { ActionProgramService } from './action-program.service.js';
import { CapturingActionReporter } from './action-reporter.spec-support.js';
import { BuildModeService } from './build-mode.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

const buildEntry = join('/action', 'dist', ActionMode.build, 'index.mjs');

/**
 * The real pipeline with the SDK's test step skipped (as the CLI's own integrate spec does), which
 * counts how many builds it was asked for.
 */
class CountingCore {
  builds = 0;

  private readonly core = createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  });

  build(request: IBuildRequest): Promise<IBuildOutcome> {
    this.builds += 1;
    return this.core.build({ ...request, isTestStepSkipped: true });
  }
}

/**
 * The action's build mode through the real pipeline: the acme fixture, whose TypeScript output path
 * is a local clone of a local bare repository. Every repository is temporary. One build runs
 * `tsc`, so the file is a `unit-process` spec.
 */
describe('the action build mode', () => {
  let root: string;
  let workspace: string;
  let clone: string;
  let remote: string;
  let core: CountingCore;

  /** Runs git in an isolated environment, so no inherited `GIT_*` variable reaches it. */
  function git(cwd: string, args: readonly string[]): string {
    const child = spawnSync('git', ['-c', 'core.autocrlf=false', ...args], {
      cwd,
      encoding: 'utf8',
      env: new EnvService().resolveIsolatedEnvironment({
        GIT_AUTHOR_NAME: 'spec',
        GIT_AUTHOR_EMAIL: 'spec@example.invalid',
        GIT_COMMITTER_NAME: 'spec',
        GIT_COMMITTER_EMAIL: 'spec@example.invalid',
      }),
    });
    expect(child.status, `git ${args.join(' ')}: ${child.stderr}`).toBe(0);
    return child.stdout.trim();
  }

  /** Runs the action once, as a push whose head commit has this message started it. */
  async function runPush(
    message: string,
    forgeEnvironment: NodeJS.ProcessEnv = {},
  ): Promise<ActionExitCode> {
    const eventPath = join(root, 'event.json');
    writeFileSync(eventPath, JSON.stringify({ head_commit: { message } }));
    const diagnosticsModule = createDiagnosticsModule();
    const program = new ActionProgramService(
      new ActionInputService(),
      diagnosticsModule,
      new CapturingActionReporter(),
      new Map([
        [ActionMode.build, new BuildModeService(core, workspace, new ActionInputService())],
      ]),
    );
    return program.run(buildEntry, { [eventPathVariable]: eventPath, ...forgeEnvironment });
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-action-build-spec-'));
    workspace = join(root, 'workspace');
    cpSync(fixtureDirectory, workspace, { recursive: true });
    const configPath = join(workspace, 'stainless.yml');
    writeFileSync(
      configPath,
      replaceOnce(
        readFileSync(configPath, 'utf8'),
        'typescript: { package_name: acme }',
        'typescript: { package_name: acme, production_repo: acme/acme-sdk#main }',
      ),
    );
    remote = join(root, 'remotes', 'acme', 'acme-sdk.git');
    mkdirSync(remote, { recursive: true });
    git(remote, ['init', '--quiet', '--bare', '--initial-branch=main']);
    git(remote, ['config', 'receive.denyNonFastForwards', 'true']);
    clone = join(workspace, 'out', 'typescript');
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
    core = new CountingCore();
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('integrates a push onto the bare remote, and exits 0 without building when the push is the generated commit it made', async () => {
    const generatedBefore = git(remote, ['rev-parse', 'generated']);

    expect(await runPush('feat: add an endpoint')).toBe(ActionExitCode.success);

    const generated = git(remote, ['rev-parse', 'generated']);
    expect(generated).not.toBe(generatedBefore);
    expect(git(remote, ['rev-parse', 'next'])).toBe(git(clone, ['rev-parse', 'next']));
    expect(git(remote, ['ls-tree', '--name-only', 'next', '--', 'package.json', 'custom.ts'])).toBe(
      'custom.ts\npackage.json',
    );
    expect(core.builds).toBe(1);

    const generatedMessage = git(remote, ['log', '-1', '--format=%B', 'generated']);
    expect(await runPush(generatedMessage)).toBe(ActionExitCode.success);

    expect(core.builds).toBe(1);
    expect(git(remote, ['rev-parse', 'generated'])).toBe(generated);
  });

  /** Lands a `package.json` on `next` that the generator's own add conflicts with. */
  function commitConflictingPackageJson(): void {
    git(clone, ['checkout', '--quiet', 'next']);
    writeFileSync(join(clone, 'package.json'), '{ "name": "custom" }\n');
    git(clone, ['add', '--all']);
    git(clone, ['commit', '--quiet', '-m', 'custom package.json']);
    git(clone, ['push', '--quiet', 'origin', 'next']);
    git(clone, ['checkout', '--quiet', 'main']);
  }

  it('opens one pull request on the GitHub API when the integration conflicts', async () => {
    const api = await startScriptedGithubApi();
    commitConflictingPackageJson();

    await runPush('feat: add an endpoint', {
      [repositoryVariable]: 'acme/acme-sdk',
      [apiUrlVariable]: api.origin,
      [tokenVariable]: 'token',
    });

    expect(api.listPulls('acme', 'acme-sdk').map(({ state }) => state)).toEqual(['open']);
    await api.stop();
  });

  it('opens one merge request on the GitLab API under GitLab CI when the integration conflicts', async () => {
    const api = await startScriptedGitlabApi();
    commitConflictingPackageJson();

    await runPush('feat: add an endpoint', {
      GITLAB_CI: 'true',
      GITLAB_TOKEN: 'token',
      [gitlabProjectPathVariable]: 'acme/acme-sdk',
      [gitlabApiUrlVariable]: `${api.origin}/api/v4`,
    });

    expect(api.listMergeRequests('acme/acme-sdk')).toHaveLength(1);
    await api.stop();
  });

  it('opens no review request when no forge is configured, and the conflict stays on local branches', async () => {
    commitConflictingPackageJson();

    await runPush('feat: add an endpoint');

    expect(git(clone, ['branch', '--list', '*merge-conflict'])).toContain('merge-conflict');
  });
});
