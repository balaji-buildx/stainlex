import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { IntegrationBaseNotFoundException } from '../exceptions/integration-base-not-found.exception.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';
import { MergeChainService } from './merge-chain.service.js';

/** The generated commit's message: its subject and the three generator trailers. */
const generatedMessage =
  'chore: update generated SDK\n\nStainlex-Generator: 1.0.0\n' +
  'Stainlex-Spec-Hash: aaaa\nStainlex-Config-Hash: bbbb';

let scratchDirectory: string;
let repositoryPath: string;
let rootCommit: string;
let runner: RecordingProcessRunner;
let service: MergeChainService;

/**
 * Commits files on a branch, then returns to `main`, so neither `next` nor `generated` stays
 * checked out.
 *
 * @param branch - the branch that receives the commit.
 * @param files - each file's path and content.
 * @param message - the commit message.
 * @returns the new commit.
 */
function commitOn(branch: string, files: ReadonlyArray<[string, string]>, message: string): string {
  git(repositoryPath, ['checkout', '--quiet', branch]);
  if (files.length === 0) {
    git(repositoryPath, ['commit', '--quiet', '--allow-empty', '-m', message]);
  } else {
    commitFiles(repositoryPath, files, message);
  }
  const commit = git(repositoryPath, ['rev-parse', 'HEAD']);
  git(repositoryPath, ['checkout', '--quiet', 'main']);
  return commit;
}

/**
 * Parses a commit's trailers with `git interpret-trailers --parse`.
 *
 * @param revision - the commit.
 * @returns the trailer lines, trimmed.
 */
function parseTrailers(revision: string): string {
  const message = git(repositoryPath, ['log', '-1', '--format=%B', revision]);
  const child = spawnSync(gitExecutable, ['interpret-trailers', '--parse'], {
    input: message,
    encoding: 'utf8',
  });
  return child.stdout.trim();
}

/**
 * Reads a blob's raw bytes as a string.
 *
 * @param revisionPath - `<revision>:<path>`.
 * @returns its content, not trimmed.
 */
function readBlob(revisionPath: string): string {
  return spawnSync(gitExecutable, ['show', revisionPath], {
    cwd: repositoryPath,
    encoding: 'utf8',
  }).stdout;
}

/**
 * Counts the working trees the repository records, its own included.
 *
 * @returns how many `worktree` entries `git worktree list --porcelain` prints.
 */
function countWorktrees(): number {
  const listed = git(repositoryPath, ['worktree', 'list', '--porcelain']);
  return listed.split('\n').filter((line) => line.startsWith('worktree ')).length;
}

describe('MergeChainService', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-merge-chain-spec-'));
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [
      ['src/client.ts', 'export const version = 1;\n'],
    ]);
    rootCommit = git(repositoryPath, ['rev-parse', 'HEAD']);
    git(repositoryPath, ['branch', 'generated']);
    git(repositoryPath, ['branch', 'next']);
    commitOn('next', [], `seed\n\nStainlex-Generated-Commit: ${rootCommit}`);
    commitOn('next', [['src/lib/custom.ts', 'export const custom = true;\n']], 'custom code');
    runner = new RecordingProcessRunner();
    service = new MergeChainService(new GitRepositoryService(runner, gitExecutable));
  });

  afterEach(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('lands a clean pick with rerere, keeping the generated trailers and adding its own', async () => {
    const generatedCommit = commitOn(
      'generated',
      [['src/client.ts', 'export const version = 2;\n']],
      generatedMessage,
    );

    const outcome = await service.integrate(repositoryPath, 'next', 'generated');

    expect(outcome).toEqual({
      commit: git(repositoryPath, ['rev-parse', 'next']),
      conflictingPaths: [],
    });
    expect(parseTrailers('next')).toBe(
      'Stainlex-Generator: 1.0.0\nStainlex-Spec-Hash: aaaa\nStainlex-Config-Hash: bbbb\n' +
        `Stainlex-Generated-Commit: ${generatedCommit}`,
    );
    expect(git(repositoryPath, ['show', 'next:src/client.ts'])).toBe('export const version = 2;');
    expect(git(repositoryPath, ['show', 'next:src/lib/custom.ts'])).toBe(
      'export const custom = true;',
    );
    const pick = runner.requests.find((request) => request.args.includes('cherry-pick'));
    expect(pick?.args.slice(-5)).toEqual([
      '-c',
      'rerere.enabled=true',
      'cherry-pick',
      '--no-commit',
      generatedCommit,
    ]);
    expect(countWorktrees()).toBe(1);
  });

  it('queues two generated commits in order, dequeues them, and keeps the custom commit intact', async () => {
    const first = commitOn('generated', [['src/client.ts', 'v2\n']], generatedMessage);
    const second = commitOn('generated', [['src/client.ts', 'v3\n']], generatedMessage);

    await expect(
      service.listQueue(repositoryPath, 'next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([first, second]);
    const firstOutcome = await service.integrate(repositoryPath, 'next', first);
    await expect(
      service.listQueue(repositoryPath, 'next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([second]);
    const secondOutcome = await service.integrate(repositoryPath, 'next', second);
    await expect(
      service.listQueue(repositoryPath, 'next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([]);

    expect(firstOutcome.conflictingPaths).toEqual([]);
    expect(secondOutcome.conflictingPaths).toEqual([]);
    expect(readBlob('next:src/lib/custom.ts')).toBe('export const custom = true;\n');
    expect(readBlob('next:src/client.ts')).toBe('v3\n');
  });

  it('dequeues by trailer after a resolution that changed the patch, on the first-parent chain only', async () => {
    const first = commitOn('generated', [['src/client.ts', 'v2\n']], generatedMessage);
    const second = commitOn('generated', [['src/client.ts', 'v3\n']], generatedMessage);
    commitOn(
      'next',
      [['src/client.ts', 'v2 resolved by hand\n']],
      `resolve conflict\n\nStainlex-Generated-Commit: ${first}`,
    );
    git(repositoryPath, ['branch', 'side', 'next']);
    commitOn('side', [], `decoy\n\nStainlex-Generated-Commit: ${second}`);
    git(repositoryPath, ['checkout', '--quiet', 'next']);
    git(repositoryPath, ['merge', '--quiet', '--no-ff', '-m', 'merge side', 'side']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);

    await expect(
      service.listQueue(repositoryPath, 'next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([second]);
  });

  it('reports a conflicting file and leaves the integrated branch and the worktrees as they were', async () => {
    commitOn('next', [['src/client.ts', 'export const version = 1; // custom\n']], 'edit');
    const integratedTip = git(repositoryPath, ['rev-parse', 'next']);
    const conflicting = commitOn(
      'generated',
      [['src/client.ts', 'export const version = 2;\n']],
      generatedMessage,
    );
    const later = commitOn('generated', [['src/later.ts', 'later\n']], generatedMessage);

    const outcome = await service.integrate(repositoryPath, 'next', conflicting);

    expect(outcome).toEqual({ commit: null, conflictingPaths: ['src/client.ts'] });
    await expect(
      service.listQueue(repositoryPath, 'next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([conflicting, later]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(integratedTip);
    expect(countWorktrees()).toBe(1);
    expect(git(repositoryPath, ['status', '--porcelain'])).toBe('');
    const added = runner.requests.find((request) => request.args.includes('add'));
    const scratchWorktree = added?.args.at(-2) ?? '';
    expect(scratchWorktree).toMatch(/stainlex-git-worktree-/);
    expect(existsSync(dirname(scratchWorktree))).toBe(false);
  });

  it('commits an empty pick with its trailer, so a change already integrated still dequeues', async () => {
    commitOn('next', [['src/client.ts', 'v2\n']], 'applied by hand');
    const generatedCommit = commitOn('generated', [['src/client.ts', 'v2\n']], generatedMessage);

    const outcome = await service.integrate(repositoryPath, 'next', generatedCommit);

    expect(outcome).toEqual({
      commit: git(repositoryPath, ['rev-parse', 'next']),
      conflictingPaths: [],
    });
    expect(git(repositoryPath, ['rev-parse', 'next^{tree}'])).toBe(
      git(repositoryPath, ['rev-parse', 'next~1^{tree}']),
    );
    expect(parseTrailers('next')).toContain(`Stainlex-Generated-Commit: ${generatedCommit}`);
    await expect(
      service.listQueue(repositoryPath, 'next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([]);
  });

  it('starts a new SDK with no trailer from the merge base, then from its own trailer (ON-37)', async () => {
    git(repositoryPath, ['branch', 'new-next', rootCommit]);
    commitOn('new-next', [['src/lib/custom.ts', 'mine\n']], 'custom code');
    const first = commitOn('generated', [['src/client.ts', 'v2\n']], generatedMessage);
    const second = commitOn('generated', [['src/client.ts', 'v3\n']], generatedMessage);

    await expect(
      service.listQueue(repositoryPath, 'new-next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([first, second]);
    await service.integrate(repositoryPath, 'new-next', first);
    await expect(
      service.listQueue(repositoryPath, 'new-next', 'generated').then(({ commits }) => commits),
    ).resolves.toEqual([second]);
  });

  it('refuses a queue when the integrated branch has no trailer and shares no history (ON-37)', async () => {
    git(repositoryPath, ['checkout', '--quiet', '--orphan', 'unrelated']);
    commitFiles(repositoryPath, [['other.txt', 'other\n']], 'unrelated root');
    git(repositoryPath, ['checkout', '--quiet', '--force', 'main']);

    const failure = await service
      .listQueue(repositoryPath, 'unrelated', 'generated')
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(IntegrationBaseNotFoundException);
    expect(failure).toMatchObject({ code: 'integrationBaseNotFound', exitCode: 1 });
  });
});
