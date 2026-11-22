import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  DiagnosticCollector,
  DiagnosticSeverity,
  diagnosticCatalogue,
} from '@stainlex/diagnostics';
import {
  CustomCodeInvariantService,
  GitRepositoryService,
  type ICustomCodeInvariantOutcome,
} from '@stainlex/repo';
import { afterAll, describe, expect, it } from 'vitest';

import { AdoptionLayoutVariant } from '../enums/adoption-layout-variant.enum.js';
import type { IAdoptionIntegration } from '../interfaces/i-adoption-integration.js';
import type { IAdoptionLayout } from '../interfaces/i-adoption-layout.js';
import { AdoptionInvariantService } from './adoption-invariant.service.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-adoption-invariant-'));
const gitRepositoryService = new GitRepositoryService(new SpawnProcessRunner(), gitExecutable);

/** The layout every scenario shares: G0 on `generated`, N0 on `next`. */
const layout: IAdoptionLayout = {
  variant: AdoptionLayoutVariant.hashesPresent,
  generatedRef: 'refs/heads/generated',
  integratedRef: 'refs/heads/next',
  integratedBranch: 'next',
  stats: null,
  hasReleasePleaseConfig: true,
  hasReleasePleaseManifest: true,
  releaseBranches: [],
  workingBranches: [],
  scripts: [],
  workflows: [],
  hasStlcWorkspace: false,
  stlcCrossCheckLine: null,
};

/** The lines of G0's client below the one the drift changes, far enough apart for a separate hunk. */
const clientTail =
  'export const d = 4;\nexport const e = 5;\nexport const f = 6;\nexport const g = 7;\n';

/**
 * Writes the client with a marker after its second line, the one the drift changes.
 *
 * @param marker - appended to `b`'s line; empty for G0's own line.
 * @param tail - the lines below.
 * @returns the file's text.
 */
function writeClient(marker: string, tail = clientTail): string {
  return `export const a = 1;\nexport const b = 2;${marker}\nexport const c = 3;\n${tail}`;
}

/** G0's files: a generated client, a version file listed in `extra-files`, and the manifest. */
const generatedFiles: Readonly<Record<string, string>> = {
  'src/client.ts': writeClient(''),
  'src/version.ts': "export const VERSION = '1.0.0';\n",
  'package.json': '{\n  "name": "acme",\n  "version": "1.0.0",\n  "dependencies": {}\n}\n',
};

/** N0's custom file, which no generated commit touches. */
const customFile = 'src/custom.ts';

/**
 * Runs git with an empty environment and `core.autocrlf=false`.
 *
 * @param repositoryPath - where git runs.
 * @param gitArguments - the subcommand and its arguments.
 * @returns stdout, trimmed.
 */
function git(repositoryPath: string, ...gitArguments: string[]): string {
  const child = spawnSync(
    gitExecutable,
    [
      '-c',
      'core.autocrlf=false',
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t.invalid',
      ...gitArguments,
    ],
    { cwd: repositoryPath, env: {}, encoding: 'utf8' },
  );
  if (child.status !== 0) {
    throw new Error(`git ${gitArguments.join(' ')} failed: ${child.stderr}`);
  }
  return child.stdout.trim();
}

/**
 * Writes files and commits them on the checked-out branch.
 *
 * @param repositoryPath - the repository.
 * @param files - each path and its content.
 * @param message - the commit message.
 * @returns the new commit.
 */
function commitFiles(
  repositoryPath: string,
  files: Readonly<Record<string, string>>,
  message: string,
): string {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repositoryPath, path)), { recursive: true });
    writeFileSync(join(repositoryPath, path), content);
  }
  git(repositoryPath, 'add', '--all');
  git(repositoryPath, 'commit', '--quiet', '--allow-empty', '-m', message);
  return git(repositoryPath, 'rev-parse', 'HEAD');
}

/** The commits of one scenario. */
interface IAdoptionCommits {
  /** The clone. */
  clonePath: string;
  /** G0, N0, G1 and N1. */
  integration: IAdoptionIntegration;
}

/**
 * Builds G0 and N0, then G1 (G0 plus the drift) and N1 (G1 cherry-picked onto N0, then
 * `injected` written over it in the same commit), with `generated` at G1 and `next` at N1.
 *
 * @param name - the clone's directory name.
 * @param n0Files - what N0 writes over G0: custom code and release state.
 * @param drift - what G1 writes over G0.
 * @param injected - what N1 writes beyond the drift; empty for an honest integration.
 * @returns the clone and the four commits.
 */
function createAdoption(
  name: string,
  n0Files: Readonly<Record<string, string>>,
  drift: Readonly<Record<string, string>>,
  injected: Readonly<Record<string, string>>,
): IAdoptionCommits {
  const clonePath = join(scratchDirectory, name);
  mkdirSync(clonePath);
  git(clonePath, 'init', '--quiet', '--initial-branch=generated');
  const g0 = commitFiles(clonePath, generatedFiles, 'chore: update generated SDK');
  git(clonePath, 'checkout', '--quiet', '-b', 'next');
  const n0 = commitFiles(clonePath, n0Files, 'feat: custom code');
  git(clonePath, 'checkout', '--quiet', 'generated');
  const g1 = commitFiles(clonePath, drift, 'chore(internal): adopt stainlex generator');
  git(clonePath, 'checkout', '--quiet', 'next');
  git(clonePath, 'cherry-pick', '--no-commit', '--allow-empty', g1);
  const n1 = commitFiles(clonePath, injected, 'chore(internal): adopt stainlex generator');
  git(clonePath, 'checkout', '--quiet', '--detach', g0);
  const integration: IAdoptionIntegration = {
    baseGenerated: g0,
    adoptedGenerated: g1,
    baseIntegrated: n0,
    adoptedIntegrated: n1,
    conflict: null,
    resolvedPaths: [],
  };
  return { clonePath, integration };
}

/** M6's check, made to report a hold without comparing or resetting anything. */
class HeldInvariant extends CustomCodeInvariantService {
  override check(): Promise<ICustomCodeInvariantOutcome> {
    return Promise.resolve({ isHeld: true, changedPaths: [], exemptHunks: [], absorbedHunks: [] });
  }
}

/**
 * Verifies a scenario's adoption with the given M6 check.
 *
 * @param adoption - the clone and its commits.
 * @param collector - receives the findings.
 * @param invariant - M6's check; the real one by default.
 * @returns the outcome.
 */
function verify(
  adoption: IAdoptionCommits,
  collector: DiagnosticCollector,
  invariant: CustomCodeInvariantService = new CustomCodeInvariantService(gitRepositoryService),
): ReturnType<AdoptionInvariantService['verify']> {
  return new AdoptionInvariantService({
    gitRepositoryService,
    customCodeInvariantService: invariant,
  }).verify({
    clonePath: adoption.clonePath,
    layout,
    integration: adoption.integration,
    releaseManagedPaths: ['src/version.ts'],
    collector,
  });
}

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('AdoptionInvariantService', () => {
  const drift = {
    'src/client.ts': writeClient(' // stainlex'),
  };
  const custom = { [customFile]: 'export const custom = 1;\nexport const other = 2;\n' };

  it('raises CustomCodeChanged for one injected custom-line change', async () => {
    const adoption = createAdoption('injected', custom, drift, {
      [customFile]: 'export const custom = 1;\nexport const other = 3;\n',
    });
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const outcome = await verify(adoption, collector);

    const [diagnostic, ...others] = collector.list();
    expect(others).toEqual([]);
    expect(diagnostic).toMatchObject({
      code: 'Adoption/CustomCodeChanged',
      severity: DiagnosticSeverity.fatal,
    });
    expect(diagnostic?.message).toContain(customFile);
    expect(outcome).toMatchObject({
      isHeld: false,
      driftMismatchPaths: [customFile],
      customCodeChangedPaths: [customFile],
    });
    const { clonePath, integration } = adoption;
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.baseGenerated);
    expect(git(clonePath, 'rev-parse', 'next')).toBe(integration.baseIntegrated);
  });

  it('holds for an honest integration and moves nothing', async () => {
    const adoption = createAdoption('honest', custom, drift, {});
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const outcome = await verify(adoption, collector);

    expect(collector.list()).toEqual([]);
    expect(outcome).toMatchObject({
      isHeld: true,
      driftMismatchPaths: [],
      customCodeChangedPaths: [],
    });
    const { clonePath, integration } = adoption;
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
    expect(git(clonePath, 'rev-parse', 'next')).toBe(integration.adoptedIntegrated);
  });

  it('holds when G0 and N0 differ by a released version that T1 carries', async () => {
    const released = {
      ...custom,
      'src/version.ts': "export const VERSION = '1.1.0';\n",
      'package.json': '{\n  "name": "acme",\n  "version": "1.1.0",\n  "dependencies": {}\n}\n',
    };
    const adoption = createAdoption(
      'released',
      released,
      {
        ...drift,
        'src/version.ts': released['src/version.ts'],
        'package.json': released['package.json'],
      },
      {},
    );
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const outcome = await verify(adoption, collector);

    expect(collector.list()).toEqual([]);
    expect(outcome?.isHeld).toBe(true);
    expect(outcome?.absorbedHunks.map((hunk) => hunk.path)).toEqual(['package.json']);
  });

  it("raises for a drift hunk missing from N1 when M6's check holds, and resets both branches", async () => {
    const adoption = createAdoption('missing', custom, drift, {
      'src/client.ts': generatedFiles['src/client.ts'] ?? '',
    });
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const outcome = await verify(adoption, collector, new HeldInvariant(gitRepositoryService));

    expect(collector.list().map((diagnostic) => diagnostic.code)).toEqual([
      'Adoption/CustomCodeChanged',
    ]);
    expect(outcome).toMatchObject({
      isHeld: false,
      driftMismatchPaths: ['src/client.ts'],
      customCodeChangedPaths: [],
    });
    const { clonePath, integration } = adoption;
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.baseGenerated);
    expect(git(clonePath, 'rev-parse', 'next')).toBe(integration.baseIntegrated);
  });

  it('exempts a mismatch on a path resolved in the adoption conflict PR', async () => {
    const adoption = createAdoption('resolved', custom, drift, {
      'src/client.ts': writeClient(' // resolved'),
    });
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const outcome = await verify(
      { ...adoption, integration: { ...adoption.integration, resolvedPaths: ['src/client.ts'] } },
      collector,
    );

    expect(collector.list()).toEqual([]);
    expect(outcome?.isHeld).toBe(true);
  });

  it('raises for an extra hunk away from D on a resolved path', async () => {
    const adoption = createAdoption('resolved-extra', custom, drift, {
      'src/client.ts': writeClient(' // resolved', clientTail.replace('g = 7', 'g = 70')),
    });
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const outcome = await verify(
      { ...adoption, integration: { ...adoption.integration, resolvedPaths: ['src/client.ts'] } },
      collector,
    );

    expect(collector.list().map((diagnostic) => diagnostic.code)).toEqual([
      'Adoption/CustomCodeChanged',
    ]);
    expect(outcome).toMatchObject({ isHeld: false, driftMismatchPaths: ['src/client.ts'] });
    const { clonePath, integration } = adoption;
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.baseGenerated);
    expect(git(clonePath, 'rev-parse', 'next')).toBe(integration.baseIntegrated);
  });

  it('defers to the conflict review when D did not apply, raising nothing', async () => {
    const adoption = createAdoption('conflict', custom, drift, {});
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const { integration } = adoption;

    const outcome = await verify(
      {
        ...adoption,
        integration: {
          ...integration,
          adoptedIntegrated: null,
          conflict: {
            previousGenerated: integration.baseGenerated,
            conflictingCommit: integration.adoptedGenerated,
            conflictingPaths: ['src/client.ts'],
            isMergeVetFailure: false,
          },
        },
      },
      collector,
    );

    expect(outcome).toBeNull();
    expect(collector.list()).toEqual([]);
  });
});
