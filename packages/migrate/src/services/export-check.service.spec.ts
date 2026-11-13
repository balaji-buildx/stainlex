import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import { NodeFileSystem } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IStainlessRepoOptions } from '../../../../test/support/interfaces/i-stainless-repo-options.js';
import { buildStainlessRepository } from '../../../../test/support/stainless-repo-builder.mjs';
import type { IExportCheckRequest } from '../interfaces/i-export-check-request.js';
import type { IExportCheckResult } from '../interfaces/i-export-check-result.js';
import type { IMigrationInputs } from '../interfaces/i-migration-inputs.js';
import { ExportCheckService } from './export-check.service.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-export-check-'));
const workspaceRoot = join(scratchDirectory, 'workspace');
const runner = new SpawnProcessRunner();
const service = new ExportCheckService({
  fileSystem: new NodeFileSystem(),
  gitRepositoryService: new GitRepositoryService(runner, gitExecutable),
  gitBranchService: new GitBranchService(runner, gitExecutable),
});

const inputs: IMigrationInputs = {
  configPath: 'stainless.yml',
  projectName: null,
  specPaths: ['openapi.yml'],
  workspaceFilePath: null,
  discoveryRule: 'the current-directory stainless.yml',
  configHash: '0'.repeat(32),
  specHash: '1'.repeat(32),
  transformCount: 0,
};

let repositoryCount = 0;

/** Builds a mirror from the options and returns its path. */
function mirrorOf(options: Partial<IStainlessRepoOptions> = {}): string {
  repositoryCount += 1;
  return buildStainlessRepository(scratchDirectory, `sdk-${String(repositoryCount)}`, options)
    .mirrorPath;
}

/** Runs the check over a complete export, with the given parts replaced. */
async function checkWith(
  overrides: Partial<Omit<IExportCheckRequest, 'collector'>>,
): Promise<{ diagnostics: readonly IDiagnostic[]; result: IExportCheckResult }> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const result = await service.check({
    workspaceRoot,
    inputs,
    classification: {
      keys: [],
      extensions: [],
      editions: { topLevel: '2025-10-10', byTarget: [{ target: 'typescript', edition: 'x' }] },
    },
    configRepository: null,
    transformedSpecPath: 'openapi.with-transforms.yml',
    buildRecordPath: 'builds.json',
    repositoryPaths: [mirrorOf()],
    ...overrides,
    collector,
  });
  return { diagnostics: collector.list(), result };
}

/** Asserts exactly one `Migration/ExportIncomplete`, for the item, at the severity, and nothing else. */
function expectOnlyItem(
  diagnostics: readonly IDiagnostic[],
  item: string,
  severity: DiagnosticSeverity,
): void {
  expect(diagnostics).toHaveLength(1);
  expect(diagnostics[0]).toMatchObject({ code: 'Migration/ExportIncomplete', severity });
  expect(diagnostics[0]?.message).toContain(`${item} `);
}

describe('ExportCheckService', () => {
  beforeAll(() => {
    mkdirSync(workspaceRoot);
    for (const file of ['stainless.yml', 'openapi.with-transforms.yml', 'builds.json']) {
      writeFileSync(join(workspaceRoot, file), 'x: 1\n');
    }
  });

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('passes a complete export with five manual lines', async () => {
    const { diagnostics, result } = await checkWith({});

    expect(diagnostics).toEqual([]);
    expect(result.manualItems.map(({ id }) => id)).toEqual(['X4', 'X8', 'X9', 'X10', 'X11']);
  });

  it('raises X1 at error', async () => {
    const missing = await checkWith({ inputs: { ...inputs, configPath: 'gone.yml' } });
    const unparsed = await checkWith({ classification: null });

    expectOnlyItem(missing.diagnostics, 'X1', DiagnosticSeverity.error);
    expectOnlyItem(unparsed.diagnostics, 'X1', DiagnosticSeverity.error);
  });

  it('raises X1 at error when the config repository has no such file', async () => {
    const { workingPath } = buildStainlessRepository(scratchDirectory, 'config-repo');
    const { diagnostics } = await checkWith({
      configRepository: { path: workingPath, filePath: 'stainless.yml' },
    });

    expectOnlyItem(diagnostics, 'X1', DiagnosticSeverity.error);
  });

  it('raises X2 at error', async () => {
    const { diagnostics } = await checkWith({ inputs: { ...inputs, specHash: null } });

    expectOnlyItem(diagnostics, 'X2', DiagnosticSeverity.error);
  });

  it('raises X3 at warning', async () => {
    const { diagnostics } = await checkWith({ transformedSpecPath: null });

    expectOnlyItem(diagnostics, 'X3', DiagnosticSeverity.warning);
  });

  it('raises X5 at warning', async () => {
    const { diagnostics } = await checkWith({ buildRecordPath: 'no-such-record.json' });

    expectOnlyItem(diagnostics, 'X5', DiagnosticSeverity.warning);
  });

  it.each([
    ['generated branch', { hasGeneratedBranch: false }],
    ['tags', { releaseTag: null }],
    ['integrated branch', { integratedBranch: 'develop' }],
  ])('raises X6 at error for a mirror with no %s', async (_label, options) => {
    const { diagnostics } = await checkWith({ repositoryPaths: [mirrorOf(options)] });

    expectOnlyItem(diagnostics, 'X6', DiagnosticSeverity.error);
  });

  it('accepts main as the integrated branch', async () => {
    const { diagnostics } = await checkWith({
      repositoryPaths: [mirrorOf({ integratedBranch: 'main' })],
    });

    expect(diagnostics).toEqual([]);
  });

  it.each([
    ['a path that does not exist', join(scratchDirectory, 'no-such-directory')],
    ['a directory that is not a git repository', workspaceRoot],
  ])('raises X6 for %s and still checks the next repository', async (_label, path) => {
    const { diagnostics } = await checkWith({
      repositoryPaths: [path, mirrorOf({ hasApiReference: false })],
    });

    expect(diagnostics.map(({ message }) => message.split(' ')[0])).toEqual(['X6', 'X12']);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'Migration/ExportIncomplete',
      'Migration/ExportIncomplete',
    ]);
  });

  it('raises X1 for a config repository that is not a repository, without throwing', async () => {
    const { diagnostics } = await checkWith({
      configRepository: {
        path: join(scratchDirectory, 'no-such-directory'),
        filePath: 'stainless.yml',
      },
    });

    expectOnlyItem(diagnostics, 'X1', DiagnosticSeverity.error);
  });

  it('raises X7 at error, and Adoption/GeneratedNotIntegrated at fatal', async () => {
    const { diagnostics } = await checkWith({
      repositoryPaths: [mirrorOf({ unintegratedCommitCount: 1 })],
    });

    expect(diagnostics.map(({ code, severity }) => ({ code, severity }))).toEqual([
      { code: 'Adoption/GeneratedNotIntegrated', severity: DiagnosticSeverity.fatal },
      { code: 'Migration/ExportIncomplete', severity: DiagnosticSeverity.error },
    ]);
    expect(diagnostics[1]?.message).toContain('X7 ');
  });

  it.each([
    ['the release tag', { manifestVersion: '1.2.0', releaseTag: 'v0.0.1' }],
    ['api.md', { hasApiReference: false }],
    ['the tests', { hasTestsDirectory: false }],
    ['the manifest', { manifestVersion: null }],
  ])('raises X12 at error when %s is missing', async (_label, options) => {
    const { diagnostics } = await checkWith({ repositoryPaths: [mirrorOf(options)] });

    expectOnlyItem(diagnostics, 'X12', DiagnosticSeverity.error);
  });

  it('checks every repository given', async () => {
    const { diagnostics } = await checkWith({
      repositoryPaths: [mirrorOf(), mirrorOf({ hasApiReference: false }), mirrorOf()],
    });

    expectOnlyItem(diagnostics, 'X12', DiagnosticSeverity.error);
  });
});
