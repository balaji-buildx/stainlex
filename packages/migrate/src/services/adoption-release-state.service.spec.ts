import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import {
  ReleaseConfigService,
  ReleaseFileInvalidException,
  ReleaseJsonService,
  ReleaseManifestService,
} from '@stainlex/release';
import { GitRepositoryService } from '@stainlex/repo';
import { YamlSourceService } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { buildStainlessRepository } from '../../../../test/support/stainless-repo-builder.mjs';
import {
  millisecondsPerDay,
  staleReleasePrCode,
} from '../constants/adoption-release-state.constant.js';
import type { IAdoptionOpenReleasePullRequest } from '../interfaces/i-adoption-open-release-pull-request.js';
import type { IAdoptionReleaseState } from '../interfaces/i-adoption-release-state.js';
import { AdoptionLayoutService } from './adoption-layout.service.js';
import { AdoptionReleaseStateService } from './adoption-release-state.service.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-adoption-release-state-'));
const gitRepositoryService = new GitRepositoryService(new SpawnProcessRunner(), gitExecutable);
const layoutService = new AdoptionLayoutService({ gitRepositoryService });
const json = new ReleaseJsonService();
const now = new Date('2026-11-21T12:00:00Z');
const unsupportedOptionCode = 'Release/UnsupportedOption';
const configFileName = 'release-please-config.json';

/** One release-state read: what it returned and what it raised. */
interface IRead {
  state: IAdoptionReleaseState;
  diagnostics: readonly IDiagnostic[];
}

/** Runs git in a repository as the customer. */
function git(repositoryPath: string, ...gitArguments: string[]): void {
  const child = spawnSync(
    gitExecutable,
    ['-C', repositoryPath, '-c', 'core.autocrlf=false', ...gitArguments],
    {
      encoding: 'utf8',
      env: {
        GIT_AUTHOR_NAME: 'customer',
        GIT_AUTHOR_EMAIL: 'customer@example.invalid',
        GIT_COMMITTER_NAME: 'customer',
        GIT_COMMITTER_EMAIL: 'customer@example.invalid',
      },
    },
  );
  if (child.status !== 0) {
    throw new Error(`git ${gitArguments.join(' ')} failed: ${child.stderr}`);
  }
}

/** An open release PR opened the given number of days before the fixed clock. */
function releasePullRequestOpenFor(days: number, id = '12'): IAdoptionOpenReleasePullRequest {
  return {
    id,
    title: 'release: 1.3.0',
    openedAt: new Date(now.getTime() - days * millisecondsPerDay),
  };
}

/** Builds a Stainless repository whose `next` replaces the release config's text, when asked. */
function buildRepository(
  name: string,
  editConfig: (text: string) => string = (text) => text,
): string {
  const { workingPath } = buildStainlessRepository(scratchDirectory, name);
  const configPath = join(workingPath, configFileName);
  writeFileSync(configPath, editConfig(readFileSync(configPath, 'utf8')));
  git(workingPath, 'commit', '--quiet', '--all', '--allow-empty', '-m', 'chore: release config');
  return workingPath;
}

/** Clones the repository as `adopt` does, detects its layout and reads its release state. */
async function readReleaseState(
  sourcePath: string,
  openReleasePullRequests: readonly IAdoptionOpenReleasePullRequest[] = [],
): Promise<IRead> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const repositoryPath = mkdtempSync(join(scratchDirectory, 'scratch-clone-'));
  await gitRepositoryService.clones.cloneAllRefs(sourcePath, repositoryPath);
  const { layout } = await layoutService.detect({ repositoryPath, collector });
  if (layout === null) {
    throw new Error('the fixture was refused by the layout step');
  }
  const service = new AdoptionReleaseStateService({
    gitRepositoryService,
    releaseManifestService: new ReleaseManifestService(json),
    releaseConfigService: new ReleaseConfigService(json, new YamlSourceService()),
    clock: { now: (): Date => now },
  });
  const state = await service.read({ repositoryPath, layout, openReleasePullRequests, collector });
  return { state, diagnostics: collector.list() };
}

describe('AdoptionReleaseStateService', () => {
  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('reads the manifest version and the config verbatim, raising nothing for a supported config', async () => {
    const sourcePath = buildRepository('supported');
    const manifest = readFileSync(join(sourcePath, '.release-please-manifest.json'), 'utf8');

    const { state, diagnostics } = await readReleaseState(sourcePath);

    expect(state.version).toBe((JSON.parse(manifest) as Record<string, string>)['.']);
    expect(state.config?.releaseType).toBe('node');
    expect(state.stalePullRequestIds).toEqual([]);
    expect(diagnostics).toEqual([]);
  });

  it('warns for a release PR 61 days old and not 59', async () => {
    const sourcePath = buildRepository('stale');

    const { state, diagnostics } = await readReleaseState(sourcePath, [
      releasePullRequestOpenFor(61, '61'),
      releasePullRequestOpenFor(59, '59'),
    ]);

    expect(state.stalePullRequestIds).toEqual(['61']);
    expect(diagnostics).toHaveLength(1);
    const [diagnostic] = diagnostics;
    expect(diagnostic?.code).toBe(staleReleasePrCode);
    expect(diagnostic?.severity).toBe(DiagnosticSeverity.warning);
    expect(diagnostic?.message).toContain('61 days');
  });

  it('does not warn for a release PR open exactly 60 days', async () => {
    const sourcePath = buildRepository('sixty');

    const { diagnostics } = await readReleaseState(sourcePath, [releasePullRequestOpenFor(60)]);

    expect(diagnostics).toEqual([]);
  });

  it('raises Release/UnsupportedOption for an unknown field', async () => {
    const sourcePath = buildRepository('unknown-field', (text) =>
      text.replace('"include-v-in-tag"', '"draft": true,\n  "include-v-in-tag"'),
    );

    const { diagnostics } = await readReleaseState(sourcePath);

    expect(diagnostics.map(({ code }) => code)).toEqual([unsupportedOptionCode]);
    expect(diagnostics[0]?.severity).toBe(DiagnosticSeverity.error);
    expect(diagnostics[0]?.message).toContain('draft');
  });

  it('refuses a config the release package cannot read', async () => {
    const sourcePath = buildRepository('not-json', () => '[]');

    await expect(readReleaseState(sourcePath)).rejects.toThrow(ReleaseFileInvalidException);
  });
});
