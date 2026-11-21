import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';

import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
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

/** The line the custom code edits (line 2 of the generated file). */
const originalLine = 'export const a = 1;';

/** The line the custom code writes in its place. */
const customLine = 'export const a = 10; // custom';

/**
 * A generated file with CRLF line endings, as a Windows-authored SDK may hold it. Line 2 is the
 * custom code's, line 9 is the generator's, and five lines lie between so git sees no conflict.
 *
 * @param marker - the generator's last line.
 * @param firstLine - line 2.
 * @returns the file's content.
 */
function generatedFile(marker: string, firstLine: string = originalLine): string {
  return [
    '// header',
    firstLine,
    '// 1',
    '// 2',
    '// 3',
    '// 4',
    '// 5',
    'export const b = 2;',
    marker,
    '',
  ].join('\r\n');
}

let scratchDirectory: string;
let repositoryPath: string;
let service: CustomCodeInvariantService;
let mergeChain: MergeChainService;
let collector: DiagnosticCollector;
let runner: RecordingProcessRunner;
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

/** Records both branches' tips as the state before the integration. */
function recordPreviousTips(): void {
  previousGenerated = tip('generated');
  previousIntegrated = tip('next');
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
    newGenerated: tip('generated'),
    generatedResetTarget: previousGenerated,
    releaseManagedPaths: [],
    resolvedPaths: [],
    isClosingReview: false,
    isAcceptingCustomOnlyHunks: false,
    ...overrides,
  };
}

/**
 * Integrates a new generated commit that changes the generated file.
 *
 * @param firstLine - the generated file's line 2 in the new commit.
 */
async function integrateGeneratedChange(firstLine: string = originalLine): Promise<void> {
  const generatedCommit = commitOn(
    'generated',
    [['src/api.ts', generatedFile('// generated v2', firstLine)]],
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
    commitOn(
      'next',
      [
        ['src/lib/custom.ts', 'export const custom = true;\r\nexport const again = 2;\r\n'],
        ['src/api.ts', generatedFile('// generated v1', customLine)],
      ],
      'custom code',
    );
    recordPreviousTips();
    runner = new RecordingProcessRunner();
    const gitRepository = new GitRepositoryService(runner, gitExecutable);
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

    expect(outcome).toEqual({
      isHeld: true,
      changedPaths: [],
      exemptHunks: [],
      absorbedHunks: [],
    });
    expect(collector.list()).toEqual([]);
  });

  it('ignores a CHANGELOG change, the manifest and a named extra file, and checks any other file', async () => {
    await integrateGeneratedChange();
    const release: ReadonlyArray<[string, string]> = [
      ['CHANGELOG.md', '# Changelog\n\n## 1.0.0\n'],
      ['.release-please-manifest.json', '{".":"1.0.0"}\n'],
      ['package.json', '{"version":"1.0.0"}\n'],
    ];
    commitOn('next', release, 'release');

    const named = await service.check(
      request({ releaseManagedPaths: ['package.json'] }),
      collector,
    );
    expect(named).toEqual({ isHeld: true, changedPaths: [], exemptHunks: [], absorbedHunks: [] });
    expect(collector.list()).toEqual([]);

    const unnamed = await service.check(request(), collector);

    expect(unnamed.changedPaths).toEqual(['package.json']);
  });

  it('raises the Fatal and resets both refs when a custom hunk was dropped', async () => {
    await integrateGeneratedChange();
    commitOn('next', [['src/lib/custom.ts', 'export const custom = true;\r\n']], 'drop a hunk');
    const integratedAfter = tip('next');
    const generatedAfter = tip('generated');

    const outcome = await service.check(request(), collector);

    expect(outcome.isHeld).toBe(false);
    expect(outcome.changedPaths).toEqual(['src/lib/custom.ts']);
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

  it('lists a custom hunk that overlaps a generator hunk on a resolved path as exempt', async () => {
    commitOn(
      'generated',
      [['src/api.ts', generatedFile('// generated v2', 'export const a = 2;')]],
      'v2',
    );
    commitOn(
      'next',
      [['src/api.ts', generatedFile('// generated v2', 'export const a = 2; // custom')]],
      'resolve',
    );

    const outcome = await service.check(request({ resolvedPaths: ['src/api.ts'] }), collector);

    expect(outcome.isHeld).toBe(true);
    expect(outcome.exemptHunks.map((hunk) => hunk.path)).toEqual(['src/api.ts']);
    expect(outcome.absorbedHunks).toEqual([]);
    expect(collector.list()).toEqual([]);
  });

  it('still checks a custom hunk far from the conflict in a resolved file', async () => {
    await integrateGeneratedChange();
    commitOn('next', [['src/api.ts', generatedFile('// generated v2')]], 'drop the custom edit');

    const outcome = await service.check(request({ resolvedPaths: ['src/api.ts'] }), collector);

    expect(outcome.isHeld).toBe(false);
    expect(outcome.changedPaths).toEqual(['src/api.ts']);
    expect(tip('next')).toBe(previousIntegrated);
  });

  it('absorbs a custom hunk the generator now makes itself: listed, no Fatal, refs kept', async () => {
    await integrateGeneratedChange(customLine);
    const integratedAfter = tip('next');

    const outcome = await service.check(request(), collector);

    expect(outcome.isHeld).toBe(true);
    expect(outcome.absorbedHunks.map((hunk) => hunk.path)).toEqual(['src/api.ts']);
    expect(outcome.exemptHunks).toEqual([]);
    expect(collector.list()).toEqual([]);
    expect(tip('next')).toBe(integratedAfter);
  });

  it('still checks a custom insertion one line past the conflict on a resolved path', async () => {
    const withNote = generatedFile('// generated v1').split('\r\n');
    withNote.splice(3, 0, '// custom note');
    commitOn('next', [['src/api.ts', withNote.join('\r\n')]], 'custom insertion only');
    recordPreviousTips();
    commitOn(
      'generated',
      [['src/api.ts', generatedFile('// generated v1', 'export const a = 2;')]],
      'v2',
    );
    commitOn(
      'next',
      [['src/api.ts', generatedFile('// generated v1', 'export const a = 2;')]],
      'resolve, dropping the insertion',
    );

    const outcome = await service.check(request({ resolvedPaths: ['src/api.ts'] }), collector);

    expect(outcome.isHeld).toBe(false);
    expect(outcome.changedPaths).toEqual(['src/api.ts']);
    expect(outcome.exemptHunks).toEqual([]);
  });

  it('still raises the Fatal when the reset cannot run, and moves nothing', async () => {
    await integrateGeneratedChange();
    commitOn('next', [['src/lib/custom.ts', 'export const custom = true;\r\n']], 'drop a hunk');
    const integratedAfter = tip('next');
    git(repositoryPath, ['checkout', '--quiet', 'generated']);

    await expect(service.check(request(), collector)).rejects.toBeInstanceOf(
      GitCommandFailedException,
    );

    expect(collector.list().map((diagnostic) => diagnostic.code)).toEqual([
      'Repo/CustomCodeChanged',
    ]);
    expect(tip('next')).toBe(integratedAfter);
  });

  it('compares more than one batch of hunks', async () => {
    const lines = (edited: boolean): string =>
      Array.from({ length: 240 }, (_, index) =>
        edited && index % 2 === 1 ? `edited ${String(index)}` : `line ${String(index)}`,
      ).join('\n');
    commitOn('generated', [['src/lib/many.ts', lines(false)]], 'many');
    git(repositoryPath, ['checkout', '--quiet', 'next']);
    git(repositoryPath, ['merge', '--quiet', '--no-edit', 'generated']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    commitOn('next', [['src/lib/many.ts', lines(true)]], 'edit every other line');
    recordPreviousTips();
    await integrateGeneratedChange();
    runner.requests.length = 0;

    const held = await service.check(request(), collector);
    const patchIdCalls = runner.requests.filter((one) => one.args.includes('patch-id')).length;
    commitOn(
      'next',
      [['src/lib/many.ts', lines(true).replace('edited 239', 'line 239')]],
      'drop one',
    );
    const dropped = await service.check(request(), collector);

    expect(held.isHeld).toBe(true);
    expect(patchIdCalls).toBeGreaterThanOrEqual(4);
    expect(dropped.changedPaths).toEqual(['src/lib/many.ts']);
  });

  it('catches a change to a byte that is not valid UTF-8 (ON-59)', async () => {
    const latinPath = 'src/lib/latin.ts';
    /**
     * Commits the custom file on `next` with one byte that is not valid UTF-8.
     *
     * @param byte - the byte, `0xE9` or `0xE8`.
     */
    const commitLatinFile = (byte: number): void => {
      git(repositoryPath, ['checkout', '--quiet', 'next']);
      const content = Buffer.concat([
        Buffer.from('x\n// caf'),
        Buffer.from([byte]),
        Buffer.from(' custom\n'),
      ]);
      writeFileSync(join(repositoryPath, latinPath), content);
      git(repositoryPath, ['add', '--all']);
      git(repositoryPath, ['commit', '--quiet', '-m', `custom byte ${byte.toString(16)}`]);
      git(repositoryPath, ['checkout', '--quiet', 'main']);
    };
    commitLatinFile(0xe9);
    recordPreviousTips();
    await integrateGeneratedChange();
    const carried = await service.check(request(), collector);
    commitLatinFile(0xe8);

    const changed = await service.check(request(), collector);

    expect(carried.isHeld).toBe(true);
    expect(changed.isHeld).toBe(false);
    expect(changed.changedPaths).toEqual([latinPath]);
  });

  it('compares a binary file and a path with spaces and non-ASCII characters', async () => {
    const binaryPath = 'src/lib/my file é.bin';
    commitOn('next', [[binaryPath, 'bin\0data']], 'binary custom file');
    recordPreviousTips();
    await integrateGeneratedChange();
    const carried = await service.check(request(), collector);
    commitOn('next', [[binaryPath, 'bin\0other']], 'change the binary');

    const changed = await service.check(request(), collector);

    expect(carried.isHeld).toBe(true);
    expect(changed.changedPaths).toEqual([binaryPath]);
    expect(collector.list()[0]?.message).toContain(binaryPath);
  });
});
