import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
} from '@stainlex/writer-kit';
import { GitRepositoryService } from '@stainlex/repo';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { IStainlessRepoOptions } from '../../../../test/support/interfaces/i-stainless-repo-options.js';
import type { IStainlessRepository } from '../../../../test/support/interfaces/i-stainless-repository.js';
import { buildStainlessRepository } from '../../../../test/support/stainless-repo-builder.mjs';
import { AdoptionLayoutVariant } from '../enums/adoption-layout-variant.enum.js';
import type { IAdoptionRun } from '../interfaces/i-adoption-run.js';
import { AdoptionLayoutService } from './adoption-layout.service.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-adoption-layout-'));
const spawnRunner = new SpawnProcessRunner();
const gitArgumentLog: string[][] = [];

/** Runs git for real and records each command's arguments. */
class RecordingRunner implements IProcessRunner {
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    gitArgumentLog.push([...request.args]);
    return spawnRunner.run(request);
  }
}

const service = new AdoptionLayoutService({
  gitRepositoryService: new GitRepositoryService(new RecordingRunner(), gitExecutable),
});

interface IDetection {
  run: IAdoptionRun;
  diagnostics: readonly IDiagnostic[];
}

/** Detects the layout of a repository directory and returns the run and the findings. */
async function detect(repositoryPath: string): Promise<IDetection> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const run = await service.detect({ repositoryPath, collector });
  return { run, diagnostics: collector.list() };
}

/**
 * Everything that shows a write to a repository: every ref with its target, HEAD, and the object
 * counts (loose and packed).
 */
function snapshotRepository(repositoryPath: string): string {
  const run = (...gitArguments: string[]): string =>
    spawnSync(gitExecutable, ['-C', repositoryPath, ...gitArguments], { encoding: 'utf8' }).stdout;
  return [
    run('for-each-ref', '--format=%(objectname) %(refname)'),
    run('symbolic-ref', 'HEAD'),
    run('count-objects', '-v'),
  ].join('\n');
}

const layouts: ReadonlyArray<readonly [AdoptionLayoutVariant, Partial<IStainlessRepoOptions>]> = [
  [AdoptionLayoutVariant.plain, { layout: 'plain' }],
  [AdoptionLayoutVariant.hashesPresent, { layout: 'hashesPresent' }],
  [AdoptionLayoutVariant.partlyMigrated, { layout: 'partlyMigrated' }],
  [AdoptionLayoutVariant.neverLinked, { layout: 'neverLinked' }],
  [AdoptionLayoutVariant.stlc, { layout: 'stlc' }],
];

describe('AdoptionLayoutService', () => {
  const built = new Map<AdoptionLayoutVariant, IStainlessRepository>();
  let castironStats: IStainlessRepository;
  let castironBranch: IStainlessRepository;
  let castironPlainBranch: IStainlessRepository;
  let noGenerated: IStainlessRepository;
  let noIntegrated: IStainlessRepository;

  beforeAll(() => {
    for (const [variant, options] of layouts) {
      built.set(variant, buildStainlessRepository(scratchDirectory, variant, options));
    }
    castironStats = buildStainlessRepository(scratchDirectory, 'castiron-stats', {
      layout: 'castiron',
    });
    castironBranch = buildStainlessRepository(scratchDirectory, 'castiron-branch', {
      layout: 'plain',
      extraBranches: ['codegen/castiron/main'],
    });
    castironPlainBranch = buildStainlessRepository(scratchDirectory, 'castiron-plain-branch', {
      layout: 'plain',
      extraBranches: ['castiron/main'],
    });
    noGenerated = buildStainlessRepository(scratchDirectory, 'no-generated', {
      layout: 'plain',
      hasGeneratedBranch: false,
    });
    noIntegrated = buildStainlessRepository(scratchDirectory, 'no-integrated', {
      layout: 'plain',
      integratedBranch: 'trunk',
    });
  }, 120_000);

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    gitArgumentLog.length = 0;
  });

  it.each(layouts)('detects the %s layout', async (variant) => {
    const repository = built.get(variant);
    if (repository === undefined) {
      throw new Error(`${variant} was not built`);
    }

    const { run, diagnostics } = await detect(repository.mirrorPath);

    expect(diagnostics).toEqual([]);
    expect(run.layout?.variant).toBe(variant);
  });

  it('reports the signals it read', async () => {
    const hashes = built.get(AdoptionLayoutVariant.hashesPresent);
    const stlc = built.get(AdoptionLayoutVariant.stlc);
    const partly = built.get(AdoptionLayoutVariant.partlyMigrated);

    const hashed = (await detect(hashes?.mirrorPath ?? '')).run.layout;
    const workspace = (await detect(stlc?.mirrorPath ?? '')).run.layout;
    const migrated = (await detect(partly?.mirrorPath ?? '')).run.layout;

    expect(hashed?.integratedBranch).toBe('next');
    expect(hashed?.stats).toEqual({
      configuredEndpoints: 12,
      openapiSpecUrl: `https://example.invalid/openapi-${'a'.repeat(64)}.yml`,
      openapiSpecHash: 'b'.repeat(32),
      configHash: 'c'.repeat(32),
    });
    expect(hashed?.hasReleasePleaseConfig).toBe(true);
    expect(hashed?.hasReleasePleaseManifest).toBe(true);
    expect(hashed?.stlcCrossCheckLine).toBeNull();
    expect(workspace?.hasStlcWorkspace).toBe(true);
    expect(workspace?.stlcCrossCheckLine).toContain('cross-check C0');
    expect(migrated?.workflows).toEqual(['stlc-sync.yml']);
  });

  it('reads a clone as well as a mirror, from its remote-tracking branches', async () => {
    const repository = built.get(AdoptionLayoutVariant.stlc);
    const clonePath = join(scratchDirectory, 'stlc-clone');
    const cloned = spawnSync(gitExecutable, [
      'clone',
      '--quiet',
      repository?.workingPath ?? '',
      clonePath,
    ]);
    expect(cloned.status).toBe(0);

    const { run } = await detect(clonePath);

    expect(run.layout?.variant).toBe(AdoptionLayoutVariant.stlc);
  });

  it('refuses a castiron repo with no network read', async () => {
    const fetchStub = vi.fn();
    vi.stubGlobal('fetch', fetchStub);

    const byStats = await detect(castironStats.mirrorPath);
    const byBranch = await detect(castironBranch.mirrorPath);
    const byPlainBranch = await detect(castironPlainBranch.mirrorPath);

    expect(fetchStub).toHaveBeenCalledTimes(0);
    const subcommands = gitArgumentLog.map((args) => args.find((arg) => !arg.startsWith('-')));
    expect(subcommands).not.toContain('fetch');
    expect(subcommands).not.toContain('ls-remote');
    expect(subcommands).not.toContain('clone');
    for (const refusal of [byStats, byBranch, byPlainBranch]) {
      expect(refusal.run.layout).toBeNull();
      expect(refusal.diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
        ['Adoption/ForeignGenerator', DiagnosticSeverity.fatal],
      ]);
    }
  });

  it('refuses a repo with no generated branch', async () => {
    const { run, diagnostics } = await detect(noGenerated.mirrorPath);

    expect(run.layout).toBeNull();
    expect(diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
      ['Adoption/NotStainlessLayout', DiagnosticSeverity.fatal],
    ]);
    expect(diagnostics[0]?.message).toContain('generated');
  });

  it('refuses a repo with no integrated branch', async () => {
    const { run, diagnostics } = await detect(noIntegrated.mirrorPath);

    expect(run.layout).toBeNull();
    expect(diagnostics.map(({ code }) => code)).toEqual(['Adoption/NotStainlessLayout']);
    expect(diagnostics[0]?.message).toContain('integrated');
  });

  it('writes nothing to the repository it reads', async () => {
    const repository = built.get(AdoptionLayoutVariant.plain);
    const mirrorPath = repository?.mirrorPath ?? '';
    const before = snapshotRepository(mirrorPath);

    await detect(mirrorPath);

    expect(snapshotRepository(mirrorPath)).toBe(before);
    expect(before).toContain('refs/heads/generated');
  });
});
