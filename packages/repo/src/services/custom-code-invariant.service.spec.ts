import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';

import type { ICustomCodeInvariantRequest } from '../interfaces/i-custom-code-invariant-request.js';
import { CustomCodeInvariantService } from './custom-code-invariant.service.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';
import { MergeChainService } from './merge-chain.service.js';

/** A generated file with CRLF line endings, as a Windows-authored SDK may hold it. */
const generatedFile = (marker: string): string =>
  [
    '// header',
    'export const a = 1;',
    '// 1',
    '// 2',
    '// 3',
    '// 4',
    '// 5',
    'export const b = 2;',
    marker,
    '',
  ].join('\r\n');

let scratchDirectory: string;
let repositoryPath: string;
let service: CustomCodeInvariantService;
let mergeChain: MergeChainService;
let collector: DiagnosticCollector;
let previousGenerated: string;
let previousIntegrated: string;

/**
 * Commits files on a branch, then returns to `main`, so neither branch stays checked out.
 *
 * @param branch - the branch that receives the commit.
 * @param files - each file's path and content.
 * @param message - the commit message.
 * @returns the new commit.
 */
function commitOn(branch: string, files: ReadonlyArray<[string, string]>, message: string): string {
  git(repositoryPath, ['checkout', '--quiet', branch]);
  const commit = commitFiles(repositoryPath, files, message);
  git(repositoryPath, ['checkout', '--quiet', 'main']);
  return commit;
}

/**
 * Reads where a branch points.
 *
 * @param branch - the branch.
 * @returns its tip.
 */
function tip(branch: string): string {
  return git(repositoryPath, ['rev-parse', `refs/heads/${branch}`]);
}

/**
 * Builds the request for the branches as they are now.
 *
 * @param overrides - fields to replace.
 * @returns the request.
 */
function request(
  overrides: Partial<ICustomCodeInvariantRequest> = {},
): ICustomCodeInvariantRequest {
  return {
    repositoryPath,
    generatedBranch: 'generated',
    integratedBranch: 'next',
    previousGenerated,
    previousIntegrated,
    releaseManagedPaths: [],
    resolvedPaths: [],
    ...overrides,
  };
}

/** Integrates a new generated commit that changes the generated file's last line. */
async function integrateGeneratedChange(): Promise<void> {
  const generatedCommit = commitOn(
    'generated',
    [['src/api.ts', generatedFile('// generated v2')]],
    'generated v2',
  );
  const outcome = await mergeChain.integrate(repositoryPath, 'next', generatedCommit);
  expect(outcome.conflictingPaths).toEqual([]);
}

describe('CustomCodeInvariantService', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-invariant-spec-'));
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [
      ['src/api.ts', generatedFile('// generated v1')],
      ['CHANGELOG.md', '# Changelog\n'],
    ]);
    git(repositoryPath, ['branch', 'generated']);
    git(repositoryPath, ['branch', 'next']);
    const editedByCustomCode = generatedFile('// generated v1').replace(
      'export const a = 1;',
      'export const a = 10; // custom',
    );
    commitOn(
      'next',
      [
        ['src/lib/custom.ts', 'export const custom = true;\r\nexport const again = 2;\r\n'],
        ['src/api.ts', editedByCustomCode],
      ],
      'custom code',
    );
    previousGenerated = tip('generated');
    previousIntegrated = tip('next');
    const gitRepository = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);
    service = new CustomCodeInvariantService(gitRepository);
    mergeChain = new MergeChainService(gitRepository);
    collector = new DiagnosticCollector(diagnosticCatalogue);
  });

  afterEach(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('gives an empty interdiff when a src/lib method and CRLF custom edits are carried through', async () => {
    await integrateGeneratedChange();

    const outcome = await service.check(request(), collector);

    expect(outcome).toEqual({ isHeld: true, changedPaths: [], exemptPaths: [] });
    expect(collector.list()).toEqual([]);
  });

  it('ignores a CHANGELOG change and a release-managed extra file', async () => {
    await integrateGeneratedChange();
    commitOn(
      'next',
      [
        ['CHANGELOG.md', '# Changelog\n\n## 1.0.0\n'],
        ['.release-please-manifest.json', '{".":"1.0.0"}\n'],
        ['package.json', '{"version":"1.0.0"}\n'],
      ],
      'release',
    );

    const outcome = await service.check(
      request({ releaseManagedPaths: ['package.json'] }),
      collector,
    );

    expect(outcome.isHeld).toBe(true);
  });

  it('raises the Fatal and resets both refs when a custom hunk was dropped', async () => {
    await integrateGeneratedChange();
    commitOn('next', [['src/lib/custom.ts', 'export const custom = true;\r\n']], 'drop a hunk');
    const integratedAfter = tip('next');
    const generatedAfter = tip('generated');

    const outcome = await service.check(request(), collector);

    expect(outcome).toEqual({
      isHeld: false,
      changedPaths: ['src/lib/custom.ts'],
      exemptPaths: [],
    });
    const [diagnostic] = collector.list();
    expect(diagnostic?.code).toBe('Repo/CustomCodeChanged');
    expect(diagnostic?.severity).toBe(DiagnosticSeverity.fatal);
    expect(diagnostic?.message).toContain('src/lib/custom.ts');
    expect(diagnostic?.location.surface).toBeNull();
    expect(tip('next')).toBe(previousIntegrated);
    expect(tip('generated')).toBe(previousGenerated);
    expect(integratedAfter).not.toBe(previousIntegrated);
    expect(generatedAfter).not.toBe(previousGenerated);
  });

  it('lists a resolved path as exempt and still holds', async () => {
    await integrateGeneratedChange();
    commitOn('next', [['src/lib/custom.ts', 'export const custom = false;\r\n']], 'resolve');

    const outcome = await service.check(
      request({ resolvedPaths: ['src/lib/custom.ts'] }),
      collector,
    );

    expect(outcome).toEqual({
      isHeld: true,
      changedPaths: [],
      exemptPaths: ['src/lib/custom.ts'],
    });
    expect(tip('next')).not.toBe(previousIntegrated);
  });

  it('leaves the refs alone when the custom code holds', async () => {
    await integrateGeneratedChange();
    const integratedAfter = tip('next');

    await service.check(request(), collector);

    expect(tip('next')).toBe(integratedAfter);
  });
});
