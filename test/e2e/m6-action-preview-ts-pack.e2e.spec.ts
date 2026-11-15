import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPreviewModeRunner } from '../../apps/action/src/action.module.js';
import { previewCommentFileName } from '../../apps/action/src/constants/preview-comment.constant.js';
import { PreviewArtefactKind } from '../../apps/action/src/enums/preview-artefact-kind.enum.js';
import type { IActionModeOutcome } from '../../apps/action/src/interfaces/i-action-mode-outcome.js';
import type { IPreviewComment } from '../../apps/action/src/interfaces/i-preview-comment.js';
import { ActionInputService } from '../../apps/action/src/services/action-input.service.js';
import {
  createStainlexCore,
  CryptoRandom,
  EnvService,
  SystemClock,
  ToolchainService,
} from '../../packages/core/src/index.js';
import { ToolchainKind } from '../../packages/writer-kit/src/index.js';
import { withOfflineSeedHint } from '../support/offline-install-hint.mjs';
import {
  offlineInstallEnvironment,
  repositoryRoot,
  resolveSuiteScratchRoot,
  testTimeoutMs,
} from './e2e-support.js';

/**
 * M6 task 587, the preview's TypeScript artefact on a fixture pull request: the head SDK the preview
 * itself generates is bootstrapped with its own package manager (pnpm, offline from the seeded store
 * `f34-acceptance-5` uses), built and packed, and the tarball installs into a scratch project and
 * loads. In the `rest` shard, the one that seeds the store; a machine without it fails naming the
 * seed command.
 */

const scratchRoot = resolveSuiteScratchRoot('m6-action-preview-ts-pack');
const envService = new EnvService();

/** The fixed identity of the fixture commit, and no system configuration. */
const fixtureGitEnvironment: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'stainlex fixture',
  GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
  GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
  GIT_COMMITTER_NAME: 'stainlex fixture',
  GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
  GIT_CONFIG_NOSYSTEM: '1',
};

/**
 * Runs a program in an isolated environment and requires it to succeed.
 *
 * @throws Error with its output when it fails.
 */
function run(
  command: string,
  args: readonly string[],
  cwd: string,
  variables: Readonly<Record<string, string>> = {},
): void {
  const outcome = spawnSync(command, args, {
    cwd,
    env: envService.resolveIsolatedEnvironment(variables),
    encoding: 'utf8',
  });
  if (outcome.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed:\n${outcome.stdout}${outcome.stderr}`);
  }
}

describe('the preview packs the TypeScript SDK it generates (M6 task 587)', () => {
  const specRepository = join(scratchRoot, 'spec');
  const previewDirectory = join(scratchRoot, 'preview');
  let outcome: IActionModeOutcome;

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    cpSync(join(repositoryRoot, 'test/fixtures/readme'), specRepository, { recursive: true });
    for (const args of [
      ['init', '-b', 'main'],
      ['add', '-A'],
      ['commit', '-m', 'baseline'],
    ]) {
      run('git', ['-c', 'core.autocrlf=false', ...args], specRepository, fixtureGitEnvironment);
    }
    for (const [name, value] of Object.entries(offlineInstallEnvironment)) {
      vi.stubEnv(name, value);
    }
    const actionInputService = new ActionInputService();
    outcome = await createPreviewModeRunner(
      createStainlexCore({ clock: new SystemClock(), random: new CryptoRandom() }),
      actionInputService,
    ).run(actionInputService.readInputs({ INPUT_OUTPUT_DIR: previewDirectory }), {
      GITHUB_WORKSPACE: specRepository,
      GITHUB_BASE_REF: 'main',
      GITHUB_HEAD_REF: 'add-note',
    });
  }, testTimeoutMs);

  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it('bootstraps, builds and packs the fresh head SDK, and the tarball installs and loads', () => {
    const failures = outcome.diagnostics.map(({ message }) => message).join('\n');
    expect(outcome.error).toBeNull();
    expect(failures, withOfflineSeedHint(failures)).toBe('');
    const comment = JSON.parse(
      readFileSync(join(previewDirectory, previewCommentFileName), 'utf8'),
    ) as IPreviewComment;
    const artefact = comment.targets.find(({ target }) => target === 'typescript')?.artefact;
    expect(artefact?.kind).toBe(PreviewArtefactKind.npmTarball);
    const tarball = artefact?.files[0] ?? '';
    expect(tarball).toMatch(/^artefacts\/typescript\/acme-.*\.tgz$/);
    const project = join(scratchRoot, 'consumer');
    mkdirSync(project);
    writeFileSync(
      join(project, 'package.json'),
      '{"name":"consumer","version":"1.0.0","private":true}\n',
    );
    const toolchain = new ToolchainService(envService);
    const node = toolchain.resolve(ToolchainKind.nodePackage);
    run(
      node,
      [
        toolchain.resolve(ToolchainKind.npm),
        'install',
        join(previewDirectory, tarball),
        '--offline',
        '--no-audit',
        '--no-fund',
      ],
      project,
      {
        npm_config_cache: join(scratchRoot, 'npm-cache'),
      },
    );
    run(node, ['-e', "if (typeof require('acme').Acme !== 'function') process.exit(2);"], project);
  });
});
