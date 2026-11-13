import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';

import { ConflictReviewNotResumableException } from '../exceptions/conflict-review-not-resumable.exception.js';
import { CustomCommitAfterResolutionException } from '../exceptions/custom-commit-after-resolution.exception.js';
import { IntegrateRepoInvalidException } from '../exceptions/integrate-repo-invalid.exception.js';
import { IntegrationBaseNotFoundException } from '../exceptions/integration-base-not-found.exception.js';
import { ConflictReviewMismatchException } from '../exceptions/conflict-review-mismatch.exception.js';
import { RemoteBranchRewoundException } from '../exceptions/remote-branch-rewound.exception.js';
import type { ICustomCodeInvariantOutcome } from '../interfaces/i-custom-code-invariant-outcome.js';
import type { IIntegrationChainRequest } from '../interfaces/i-integration-chain-request.js';
import { ConflictReviewService } from './conflict-review.service.js';
import { CustomCodeInvariantService } from './custom-code-invariant.service.js';
import { GeneratedBranchService } from './generated-branch.service.js';
import { GitBranchService } from './git-branch.service.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';
import { IntegrationChainService } from './integration-chain.service.js';
import { LocalGitHost } from './local.git-host.js';
import { MergeChainService } from './merge-chain.service.js';

/** The custom file, which no generated commit touches. */
const customFile: [string, string] = ['src/lib/custom.ts', 'export const custom = true;\n'];

/**
 * The generated file: line 1 is the one the custom code also edits, line 6 is the generator's alone,
 * and four lines lie between, so git merges an edit of one beside an edit of the other.
 *
 * @param firstLine - line 1's marker.
 * @param lastLine - line 6's marker.
 * @returns the file's content.
 */
function apiFile(firstLine: string, lastLine: string): [string, string] {
  const filler = [
    'export const b = 2;',
    'export const c = 3;',
    'export const d = 4;',
    'export const e = 5;',
  ];
  return [
    'src/api.ts',
    [`export const a = '${firstLine}';`, ...filler, `export const f = '${lastLine}';`, ''].join(
      '\n',
    ),
  ];
}

let scratchDirectory: string;
let remotePath: string;
let repositoryPath: string;
let firstGenerated: string;
let printed: string[];
let runner: RecordingProcessRunner;
let collector: DiagnosticCollector;
let service: IntegrationChainService;

/**
 * Commits files on a branch of the clone, then returns to `main`.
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
 * The invariant of a run that stops (a crash, Ctrl-C, a CI timeout) after the resume fast-forwarded
 * the integrated branch and picked the queue, and before the review was checked or closed.
 */
class InterruptedInvariant extends CustomCodeInvariantService {
  readonly interruption = new Error('interrupted before the invariant');

  override check(): Promise<ICustomCodeInvariantOutcome> {
    return Promise.reject(this.interruption);
  }
}

/**
 * Builds the chain over the real git services and a `LocalGitHost` that records what it prints.
 *
 * @param invariant - makes the invariant to use instead of the real one.
 * @returns the service.
 */
function createService(
  invariant?: (git: GitRepositoryService) => CustomCodeInvariantService,
): IntegrationChainService {
  const repositoryService = new GitRepositoryService(runner, gitExecutable);
  const branches = new GitBranchService(runner, gitExecutable);
  return new IntegrationChainService({
    git: repositoryService,
    branches,
    generatedBranchService: new GeneratedBranchService(runner, gitExecutable),
    mergeChain: new MergeChainService(repositoryService),
    invariant: invariant?.(repositoryService) ?? new CustomCodeInvariantService(repositoryService),
    conflictReview: new ConflictReviewService(
      repositoryService,
      branches,
      new LocalGitHost((line) => printed.push(line)),
    ),
  });
}

/**
 * The chain request for one run on `next`, pushing to the bare remote.
 *
 * @param overrides - the fields this run changes.
 * @returns the request.
 */
function chainRequest(overrides: Partial<IIntegrationChainRequest> = {}): IIntegrationChainRequest {
  return {
    repositoryPath,
    target: 'typescript',
    integratedBranch: 'next',
    committedGenerated: null,
    isPushing: true,
    isResuming: false,
    ...overrides,
  };
}

/**
 * Lands one build: a commit on `generated`, then the chain, as `build --integrate --push` does.
 *
 * @param files - the build's changed files.
 * @param message - its commit message.
 * @returns the generated commit.
 */
async function build(files: ReadonlyArray<[string, string]>, message: string): Promise<string> {
  const commit = commitOn('generated', files, message);
  await service.integrate(chainRequest({ committedGenerated: commit }), collector);
  return commit;
}

/**
 * Merges the review on the "forge": a second clone of the remote merges `generated--merge-conflict`
 * into `integrated--merge-conflict`, resolves with the given files, and pushes; the SDK clone then
 * fetches.
 *
 * @param resolution - the files as the human resolves them.
 * @param deletedPaths - files the human's resolution deletes.
 * @returns the merge commit.
 */
function mergeReviewOnForge(
  resolution: ReadonlyArray<[string, string]>,
  deletedPaths: readonly string[] = [],
): string {
  const human = join(scratchDirectory, 'human');
  git(scratchDirectory, ['clone', '--quiet', remotePath, human]);
  git(human, ['checkout', '--quiet', 'integrated--merge-conflict']);
  const merge = spawnSync(gitExecutable, ['merge', '--quiet', 'origin/generated--merge-conflict'], {
    cwd: human,
    encoding: 'utf8',
    env: {
      GIT_AUTHOR_NAME: 'human',
      GIT_AUTHOR_EMAIL: 'h@example.invalid',
      GIT_COMMITTER_NAME: 'human',
      GIT_COMMITTER_EMAIL: 'h@example.invalid',
    },
  });
  expect(merge.status).toBe(1);
  for (const [path, content] of resolution) {
    mkdirSync(dirname(join(human, path)), { recursive: true });
    writeFileSync(join(human, path), content);
  }
  for (const path of deletedPaths) {
    git(human, ['rm', '--quiet', path]);
  }
  git(human, ['add', '--all']);
  git(human, ['commit', '--quiet', '--no-edit']);
  git(human, ['push', '--quiet', 'origin', 'integrated--merge-conflict']);
  git(repositoryPath, ['fetch', '--quiet', 'origin']);
  return git(human, ['rev-parse', 'HEAD']);
}

/**
 * Clones the bare remote, as a second person or CI would.
 *
 * @param name - the clone's directory name under the scratch directory.
 * @returns its path.
 */
function cloneRemote(name: string): string {
  const clone = join(scratchDirectory, name);
  git(scratchDirectory, ['clone', '--quiet', remotePath, clone]);
  return clone;
}

/**
 * Pushes a custom commit onto `origin/next` from another clone, and moves the SDK clone's `next`
 * to it, as a fetch and a fast-forward would: custom code that reached `next` while a review is open.
 *
 * @param human - the other clone.
 * @param path - the custom file's path.
 * @returns the custom commit.
 */
function pushCustomCommitOnNext(human: string, path: string): string {
  git(human, ['checkout', '--quiet', 'next']);
  git(human, ['pull', '--quiet', '--ff-only', 'origin', 'next']);
  const commit = commitFiles(human, [[path, 'export const added = 1;\n']], `custom ${path}`);
  git(human, ['push', '--quiet', 'origin', 'next']);
  git(repositoryPath, ['fetch', '--quiet', 'origin']);
  git(repositoryPath, ['update-ref', 'refs/heads/next', 'refs/remotes/origin/next']);
  return commit;
}

/**
 * Resolves the review from another clone, optionally merging `origin/next` into it too, pushes it,
 * and fetches into the SDK clone.
 *
 * @param human - the other clone.
 * @param resolution - the files as the human resolves them; empty when the review is already
 *   resolved and only `origin/next` is merged in.
 * @param isMergingNext - also merge `origin/next`, as the resume's refusal asks.
 * @returns the review branch's new tip.
 */
function resolveOnForge(
  human: string,
  resolution: ReadonlyArray<[string, string]>,
  isMergingNext: boolean,
): string {
  git(human, ['fetch', '--quiet', 'origin']);
  git(human, ['checkout', '--quiet', 'integrated--merge-conflict']);
  spawnSync(gitExecutable, ['merge', '--quiet', 'origin/generated--merge-conflict'], {
    cwd: human,
    encoding: 'utf8',
  });
  for (const [path, content] of resolution) {
    writeFileSync(join(human, path), content);
  }
  if (resolution.length > 0) {
    git(human, ['add', '--all']);
    git(human, ['commit', '--quiet', '--no-edit']);
  }
  if (isMergingNext) {
    git(human, ['merge', '--quiet', '--no-edit', 'origin/next']);
  }
  git(human, ['push', '--quiet', 'origin', 'integrated--merge-conflict']);
  git(repositoryPath, ['fetch', '--quiet', 'origin']);
  return git(human, ['rev-parse', 'HEAD']);
}

/**
 * Tells whether a commit is on a branch of the SDK clone.
 *
 * @param commit - the commit.
 * @param branch - the branch.
 * @returns whether the branch contains it.
 */
function isOnBranch(commit: string, branch: string): boolean {
  return (
    spawnSync(gitExecutable, ['merge-base', '--is-ancestor', commit, branch], {
      cwd: repositoryPath,
    }).status === 0
  );
}

/**
 * Lists the branches the bare remote holds.
 *
 * @returns their names, sorted.
 */
function listRemoteBranches(): string[] {
  return git(remotePath, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'])
    .split('\n')
    .sort();
}

/**
 * Lists the generated commits `next`'s first-parent chain names, newest first.
 *
 * @returns each `Stainlex-Generated-Commit` value in order.
 */
function listIntegratedTrailers(): string[] {
  const printedTrailers = git(repositoryPath, [
    'log',
    '--first-parent',
    '--format=%(trailers:key=Stainlex-Generated-Commit,valueonly)',
    'next',
  ]);
  return printedTrailers.split('\n').filter((line) => line !== '');
}

/**
 * Deletes `next` from the clone and the remote, and prunes its remote-tracking ref: a new SDK.
 */
function deleteNext(): void {
  git(repositoryPath, ['branch', '--delete', '--force', 'next']);
  git(repositoryPath, ['push', '--quiet', 'origin', '--delete', 'next']);
  git(repositoryPath, ['fetch', '--quiet', '--prune', 'origin']);
}

/**
 * Checks every push the runner recorded: none has a `+` refspec or a blind `--force`, and the one
 * force flag allowed is a lease on an exact tip that goes with `--delete` (a compare-and-swap
 * delete of a review branch).
 */
function assertNoBlindForce(): void {
  const pushes = runner.requests.filter((request) => request.args.includes('push'));
  for (const { args } of pushes) {
    expect(args.some((argument) => argument.startsWith('+'))).toBe(false);
    for (const argument of args.filter((candidate) => candidate.startsWith('--force'))) {
      expect(argument).toMatch(/^--force-with-lease=refs\/heads\/[^:]+:[0-9a-f]{40}$/);
      expect(args).toContain('--delete');
    }
  }
}

/**
 * Lists the codes the collector holds.
 *
 * @returns the codes in the collector's order.
 */
function listCodes(): string[] {
  return collector.list().map(({ code }) => code);
}

beforeEach(() => {
  scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-integration-chain-spec-'));
  remotePath = join(scratchDirectory, 'remote.git');
  mkdirSync(remotePath);
  git(remotePath, ['init', '--quiet', '--bare', '--initial-branch=main']);
  git(remotePath, ['config', 'receive.denyNonFastForwards', 'true']);
  repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [apiFile('v0', 'v0')]);
  firstGenerated = git(repositoryPath, ['rev-parse', 'HEAD']);
  git(repositoryPath, ['branch', 'generated']);
  git(repositoryPath, ['branch', 'next']);
  commitOn('next', [customFile, apiFile('custom', 'v0')], 'custom code');
  git(repositoryPath, ['remote', 'add', 'origin', remotePath]);
  git(repositoryPath, ['push', '--quiet', 'origin', 'main', 'generated', 'next']);
  printed = [];
  runner = new RecordingProcessRunner();
  collector = new DiagnosticCollector(diagnosticCatalogue);
  service = createService();
});

afterEach(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('IntegrationChainService', () => {
  it('lands a clean generated commit on next and pushes both branches, fast-forward only', async () => {
    const generated = await build([apiFile('v0', 'v1')], 'build 1');

    expect(listCodes()).toEqual([]);
    expect(listIntegratedTrailers()).toEqual([generated]);
    expect(git(repositoryPath, ['show', 'next:src/api.ts'])).toBe(
      apiFile('custom', 'v1')[1].trim(),
    );
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(git(repositoryPath, ['rev-parse', 'next']));
    expect(git(remotePath, ['rev-parse', 'generated'])).toBe(generated);
    const pushes = runner.requests.filter((request) => request.args.includes('push'));
    expect(pushes.length).toBeGreaterThan(0);
    for (const request of pushes) {
      expect(request.args.some((argument) => /^--force|^\+/.test(argument))).toBe(false);
    }
  });

  it('opens a review whose merge base is the previous generated commit when the queue stops partway', async () => {
    const clean = commitOn('generated', [apiFile('v0', 'v1')], 'build 1');
    const conflicting = commitOn('generated', [apiFile('v2', 'v1')], 'build 2');

    await service.integrate(chainRequest({ committedGenerated: conflicting }), collector);

    expect(listIntegratedTrailers()).toEqual([clean]);
    expect(git(repositoryPath, ['rev-parse', 'generated'])).toBe(conflicting);
    expect(git(repositoryPath, ['rev-parse', 'generated--merge-conflict'])).toBe(conflicting);
    expect(
      git(repositoryPath, [
        'merge-base',
        'generated--merge-conflict',
        'integrated--merge-conflict',
      ]),
    ).toBe(clean);
    expect(listRemoteBranches()).toEqual([
      'generated',
      'generated--merge-conflict',
      'integrated--merge-conflict',
      'main',
      'next',
    ]);
    const [opened] = collector.list();
    expect(opened).toMatchObject({
      code: 'Repo/ConflictPrOpened',
      severity: DiagnosticSeverity.warning,
      target: 'typescript',
      location: { spec: null, config: null, surface: null },
    });
    expect(opened?.message).toContain('src/api.ts');
    expect(collector.list()).toHaveLength(1);
    expect(printed.join('\n')).toContain(
      'generated--merge-conflict (to merge) into integrated--merge-conflict',
    );
  });

  it("the resolution merge's first parent is the integrated tip", async () => {
    const integratedTip = git(repositoryPath, ['rev-parse', 'next']);
    await build([apiFile('v1', 'v0')], 'build 1');
    const openingMerge = git(repositoryPath, ['rev-parse', 'integrated--merge-conflict']);

    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);

    expect(git(repositoryPath, ['rev-parse', `${openingMerge}^1`])).toBe(integratedTip);
    expect(git(repositoryPath, ['rev-parse', `${openingMerge}^2`])).toBe(firstGenerated);
    expect(git(repositoryPath, ['rev-parse', `${resolution}^1`])).toBe(openingMerge);
  });

  it('queues two paused builds and lands both in order after the review merges, without reopening it', async () => {
    const conflicting = await build([apiFile('v1', 'v0')], 'build 1');
    const nextWhilePaused = git(repositoryPath, ['rev-parse', 'next']);
    const second = await build([apiFile('v1', 'v2')], 'build 2');
    const third = await build(
      [apiFile('v1', 'v2'), ['src/b.ts', 'export const b = 1;\n']],
      'build 3',
    );

    expect(listCodes()).toEqual([
      'Repo/ConflictPrOpened',
      'Repo/IntegrationPaused',
      'Repo/IntegrationPaused',
    ]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextWhilePaused);
    expect(git(remotePath, ['rev-parse', 'generated'])).toBe(third);

    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    collector = new DiagnosticCollector(diagnosticCatalogue);
    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual([]);
    expect(listIntegratedTrailers().slice(0, 3)).toEqual([third, second, conflicting]);
    expect(git(repositoryPath, ['rev-parse', 'next~2'])).toBe(resolution);
    expect(git(repositoryPath, ['show', 'next:src/api.ts'])).toBe(
      apiFile('v1 custom', 'v2')[1].trim(),
    );
    expect(git(repositoryPath, ['rev-parse', 'generated'])).toBe(third);
    expect(git(repositoryPath, ['branch', '--list', '*--merge-conflict'])).toBe('');
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(git(repositoryPath, ['rev-parse', 'next']));
    assertNoBlindForce();

    const nextAfter = git(repositoryPath, ['rev-parse', 'next']);
    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextAfter);
  });

  it('resumes when the forge already deleted the merged review branch, and drops the stale tracking ref', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    git(remotePath, ['branch', '--delete', '--force', 'generated--merge-conflict']);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest({ isResuming: true }), collector);

    expect(listCodes()).toEqual([]);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(repositoryPath, ['branch', '--remotes', '--list', '*--merge-conflict'])).toBe('');
  });

  it('fails under --resume while the review is unmerged, and moves nothing', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);

    await expect(
      service.integrate(chainRequest({ isResuming: true }), collector),
    ).rejects.toBeInstanceOf(ConflictReviewNotResumableException);

    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');
  });

  it('holds on a custom hunk the resolution dropped: the Fatal, the refs reset, nothing pushed', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')], [customFile[0]]);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest(), collector);

    expect(collector.list()).toMatchObject([
      { code: 'Repo/CustomCodeChanged', severity: DiagnosticSeverity.fatal },
    ]);
    expect(collector.list()[0]?.message).toContain(customFile[0]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(git(remotePath, ['rev-parse', 'integrated--merge-conflict'])).toBe(resolution);
    expect(git(repositoryPath, ['branch', '--list', 'integrated--merge-conflict'])).not.toBe('');
  });

  it('refuses to resume while a conflict branch is checked out, before anything moves', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);
    git(repositoryPath, ['checkout', '--quiet', 'generated--merge-conflict']);

    await expect(service.integrate(chainRequest(), collector)).rejects.toBeInstanceOf(
      ConflictReviewNotResumableException,
    );

    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
  });

  it('starts a missing integrated branch at the generated commit and integrates nothing (ON-42)', async () => {
    deleteNext();

    const generated = await build([apiFile('v0', 'v1')], 'build 1');

    expect(collector.list()).toMatchObject([
      {
        code: 'Repo/IntegratedBranchStarted',
        severity: DiagnosticSeverity.note,
        target: 'typescript',
        location: { spec: null, config: null, surface: null },
      },
    ]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(generated);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(generated);
    expect(git(remotePath, ['rev-parse', 'generated'])).toBe(generated);
  });

  it("refuses an integrated branch that shares no history with generated, naming 'stainlex adopt' (ON-42)", async () => {
    git(repositoryPath, ['branch', '--delete', '--force', 'next']);
    const unrelated = git(repositoryPath, ['commit-tree', 'HEAD^{tree}', '-m', 'unrelated']);
    git(repositoryPath, ['branch', 'next', unrelated]);
    commitOn('generated', [apiFile('v0', 'v1')], 'build 1');

    const refusal = service.integrate(chainRequest(), collector);

    await expect(refusal).rejects.toBeInstanceOf(IntegrationBaseNotFoundException);
    await expect(refusal).rejects.toThrow(/stainlex adopt/);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(unrelated);
  });

  describe('prepareIntegratedBranch', () => {
    const clone = (
      productionRepo: string | null,
    ): Parameters<IntegrationChainService['prepareIntegratedBranch']>[0] => ({
      target: 'typescript',
      outputPath: repositoryPath,
      productionRepo,
    });

    it('picks next, creating the local branch from origin/next when only that exists', async () => {
      git(repositoryPath, ['branch', '--delete', '--force', 'next']);

      await expect(service.prepareIntegratedBranch(clone('acme/sdk'))).resolves.toBe('next');

      expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(
        git(remotePath, ['rev-parse', 'next']),
      );
    });

    it("falls back to production_repo's #branch before a first release", async () => {
      git(repositoryPath, ['branch', 'release', firstGenerated]);
      git(repositoryPath, ['branch', '--delete', '--force', 'next']);
      git(repositoryPath, ['push', '--quiet', 'origin', '--delete', 'next']);
      git(repositoryPath, ['fetch', '--quiet', '--prune', 'origin']);

      await expect(service.prepareIntegratedBranch(clone('acme/sdk#release'))).resolves.toBe(
        'release',
      );
    });

    it('refuses an integrated branch that is checked out, and says to detach first', async () => {
      deleteNext();

      const refusal = service.prepareIntegratedBranch(clone('acme/sdk'));

      await expect(refusal).rejects.toBeInstanceOf(IntegrateRepoInvalidException);
      await expect(refusal).rejects.toThrow(/git switch --detach/);
    });

    it('names the release branch for a new SDK that has neither, without creating it (ON-42)', async () => {
      deleteNext();

      await expect(service.prepareIntegratedBranch(clone('acme/sdk#release'))).resolves.toBe(
        'release',
      );

      expect(git(repositoryPath, ['branch', '--list', 'release'])).toBe('');
    });
  });
});

describe('IntegrationChainService, resuming and closing a review', () => {
  it('resumes after the human merges next into the review: custom code added while it was open stays (ON-44)', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const human = cloneRemote('human-a');
    const extra = pushCustomCommitOnNext(human, 'src/lib/extra.ts');
    resolveOnForge(human, [apiFile('v1 custom', 'v0')], false);

    await expect(service.integrate(chainRequest(), collector)).rejects.toThrow(
      /merge 'next' into 'integrated--merge-conflict' first/,
    );
    expect(git(repositoryPath, ['for-each-ref', 'refs/stainlex'])).toBe('');

    resolveOnForge(human, [], true);
    collector = new DiagnosticCollector(diagnosticCatalogue);
    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual([]);
    expect(isOnBranch(extra, 'next')).toBe(true);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(git(repositoryPath, ['rev-parse', 'next']));
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(repositoryPath, ['for-each-ref', 'refs/stainlex'])).toBe('');
  });

  it('still catches a dropped custom hunk on the rerun after an interrupted resume that picked a commit (ON-44)', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const queued = await build([apiFile('v1', 'v2')], 'build 2');
    const openingMerge = git(repositoryPath, ['rev-parse', 'integrated--merge-conflict']);
    const human = cloneRemote('human-b');
    const extra = pushCustomCommitOnNext(human, 'src/lib/extra.ts');
    const recordedTip = git(repositoryPath, ['rev-parse', 'next']);
    resolveOnForge(human, [apiFile('v1 custom', 'v0')], true);
    git(human, ['rm', '--quiet', customFile[0]]);
    git(human, ['commit', '--quiet', '-m', 'the resolution drops custom code']);
    git(human, ['push', '--quiet', 'origin', 'integrated--merge-conflict']);
    git(repositoryPath, ['fetch', '--quiet', 'origin']);

    const interrupted = createService((repository) => new InterruptedInvariant(repository));
    await expect(interrupted.integrate(chainRequest(), collector)).rejects.toThrow('interrupted');
    expect(listIntegratedTrailers()[0]).toBe(queued);
    collector = new DiagnosticCollector(diagnosticCatalogue);
    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/CustomCodeChanged']);
    expect(collector.list()[0]?.message).toContain(customFile[0]);
    expect(recordedTip).not.toBe(git(repositoryPath, ['rev-parse', `${openingMerge}^1`]));
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(recordedTip);
    expect(isOnBranch(extra, 'next')).toBe(true);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(recordedTip);
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');
  });

  it('refuses a stale local review beside a newer fetched remote review, and pushes or deletes nothing (ON-44)', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    resolveOnForge(cloneRemote('human-c'), [apiFile('v1 custom', 'v0')], false);
    const ci = cloneRemote('ci');
    git(ci, ['checkout', '--quiet', '--detach']);
    git(ci, ['branch', 'generated', 'origin/generated']);
    git(ci, ['branch', 'next', 'origin/next']);
    git(ci, ['checkout', '--quiet', 'generated']);
    const second = commitFiles(ci, [apiFile('v2', 'v0')], 'build 2');
    git(ci, ['checkout', '--quiet', '--detach']);
    await service.integrate(
      chainRequest({ repositoryPath: ci, committedGenerated: second }),
      new DiagnosticCollector(diagnosticCatalogue),
    );
    git(repositoryPath, ['fetch', '--quiet', 'origin']);
    git(repositoryPath, ['update-ref', 'refs/heads/generated', 'refs/remotes/origin/generated']);
    const originBefore = git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)']);
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);

    const refusal = service.integrate(chainRequest(), collector);

    await expect(refusal).rejects.toBeInstanceOf(ConflictReviewMismatchException);
    await expect(refusal).rejects.toThrow(
      git(repositoryPath, ['rev-parse', 'integrated--merge-conflict']),
    );
    expect(git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)'])).toBe(
      originBefore,
    );
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
  });

  it('uses a review base branch the remote moved after the read, when it is the same review (ON-44)', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const human = join(scratchDirectory, 'human');
    const better = commitFiles(human, [apiFile('v1 custom, better', 'v0')], 'a better resolution');
    git(human, ['push', '--quiet', 'origin', 'integrated--merge-conflict']);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(better);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    assertNoBlindForce();
  });

  it('resets generated only to its tip before this build when the invariant fails with commits queued', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    await build([apiFile('v1', 'v2')], 'build 2');
    const third = await build([apiFile('v1', 'v3')], 'build 3');
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);
    mergeReviewOnForge([apiFile('v1 custom', 'v0')], [customFile[0]]);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await build([apiFile('v1', 'v4')], 'build 4');

    expect(listCodes()).toEqual(['Repo/CustomCodeChanged']);
    expect(git(repositoryPath, ['rev-parse', 'generated'])).toBe(third);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
  });

  it('keeps a review open when commits were pushed onto its head after it merged, and deletes nothing', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const human = join(scratchDirectory, 'human');
    git(human, ['checkout', '--quiet', 'generated--merge-conflict']);
    const newer = commitFiles(human, [['notes.md', 'newer\n']], 'pushed after the read');
    git(human, ['push', '--quiet', 'origin', 'generated--merge-conflict']);
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/IntegrationPaused']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(git(remotePath, ['rev-parse', 'generated--merge-conflict'])).toBe(newer);
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');
    expect(runner.requests.filter(({ args }) => args.includes('--delete'))).toEqual([]);
  });

  it('pushes a review left local by an earlier run without --push when a paused run pushes', async () => {
    commitOn('generated', [apiFile('v1', 'v0')], 'build 1');
    await service.integrate(chainRequest({ isPushing: false }), collector);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    const second = commitOn('generated', [apiFile('v1', 'v2')], 'build 2');

    await service.integrate(chainRequest({ committedGenerated: second }), collector);

    expect(listCodes()).toEqual(['Repo/ConflictPrOpened', 'Repo/IntegrationPaused']);
    expect(listRemoteBranches()).toEqual([
      'generated',
      'generated--merge-conflict',
      'integrated--merge-conflict',
      'main',
      'next',
    ]);
    expect(git(remotePath, ['rev-parse', 'integrated--merge-conflict'])).toBe(
      git(repositoryPath, ['rev-parse', 'integrated--merge-conflict']),
    );
    expect(git(remotePath, ['rev-parse', 'generated'])).toBe(second);
  });
});

describe('IntegrationChainService, closing a review only once origin is closed (ON-45)', () => {
  /**
   * Stops a resume after it fast-forwarded `next` to the resolution and picked the queue, before
   * the invariant ran: the state a crash leaves.
   */
  async function interruptResume(): Promise<void> {
    const interrupted = createService((repository) => new InterruptedInvariant(repository));
    await expect(interrupted.integrate(chainRequest(), collector)).rejects.toThrow('interrupted');
  }

  it('refuses before checking or resetting when a human committed on next after an interrupted resume', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const recordedTip = git(repositoryPath, ['rev-parse', 'next']);
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    await interruptResume();
    const human = commitOn('next', [['src/lib/extra.ts', 'export const extra = 1;\n']], 'custom');
    const originBefore = git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)']);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    for (const isPushing of [false, true]) {
      const refusal = service.integrate(chainRequest({ isPushing }), collector);
      await expect(refusal).rejects.toBeInstanceOf(CustomCommitAfterResolutionException);
      await expect(refusal).rejects.toThrow(human);
      await expect(refusal).rejects.not.toThrow(/rewind|reset the integrated branch/);
    }

    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(human);
    expect(git(repositoryPath, ['rev-parse', 'refs/stainlex/review-baseline'])).toBe(recordedTip);
    expect(git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)'])).toBe(
      originBefore,
    );
  });

  it('never refuses a good resolution on the rerun: the resolution, what was merged into it and the picks pass', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const queued = await build([apiFile('v1', 'v2')], 'build 2');
    const human = cloneRemote('human-d');
    const extra = pushCustomCommitOnNext(human, 'src/lib/extra.ts');
    const resolution = resolveOnForge(human, [apiFile('v1 custom', 'v0')], true);
    await interruptResume();
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual([]);
    expect(listIntegratedTrailers()[0]).toBe(queued);
    expect(git(repositoryPath, ['rev-parse', 'next~1'])).toBe(resolution);
    expect(isOnBranch(extra, 'next')).toBe(true);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(repositoryPath, ['for-each-ref', 'refs/stainlex'])).toBe('');
  });

  it('keeps the review and its record without --push, accepts later custom commits, and closes on a --push run', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest({ isPushing: false }), collector);

    expect(listCodes()).toEqual(['Repo/ConflictPrCloseDeferred']);
    expect(collector.list()[0]?.fix).toContain('stainlex build --integrate --push');
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(resolution);
    expect(git(repositoryPath, ['branch', '--list', '*--merge-conflict'])).not.toBe('');
    expect(git(repositoryPath, ['rev-parse', 'refs/stainlex/review-baseline'])).toBe(resolution);
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');

    const human = commitOn('next', [['src/lib/extra.ts', 'export const extra = 1;\n']], 'custom');
    await service.integrate(chainRequest({ isPushing: false }), collector);
    expect(listCodes()).toEqual(['Repo/ConflictPrCloseDeferred', 'Repo/ConflictPrCloseDeferred']);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest(), collector);
    await service.integrate(chainRequest({ isPushing: false }), collector);

    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(human);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(human);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(repositoryPath, ['branch', '--list', '*--merge-conflict'])).toBe('');
    expect(git(repositoryPath, ['for-each-ref', 'refs/stainlex'])).toBe('');
    assertNoBlindForce();
  });

  it('closes the review from a fresh clone when origin already holds the resolution on next but still has the review', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const forge = join(scratchDirectory, 'human');
    git(forge, ['push', '--quiet', 'origin', `${resolution}:refs/heads/next`]);
    const ci = cloneRemote('ci');
    git(ci, ['checkout', '--quiet', '--detach']);
    git(ci, ['branch', 'generated', 'origin/generated']);
    git(ci, ['branch', 'next', 'origin/next']);
    git(ci, ['checkout', '--quiet', 'generated']);
    const second = commitFiles(ci, [apiFile('v1', 'v2')], 'build 2');
    git(ci, ['checkout', '--quiet', '--detach']);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(
      chainRequest({ repositoryPath: ci, committedGenerated: second }),
      collector,
    );

    expect(listCodes()).toEqual([]);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(ci, ['rev-parse', 'next~1'])).toBe(resolution);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(git(ci, ['rev-parse', 'next']));
    expect(git(ci, ['show', 'next:src/api.ts'])).toBe(apiFile('v1 custom', 'v2')[1].trim());
    assertNoBlindForce();
  });

  it('refuses, without asking for a rewind, a next that contains a resolution nothing shows as checked', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    git(repositoryPath, ['update-ref', 'refs/heads/next', resolution]);

    const refusal = service.integrate(chainRequest({ isPushing: false }), collector);

    await expect(refusal).rejects.toBeInstanceOf(ConflictReviewNotResumableException);
    await expect(refusal).rejects.toThrow(/git fetch origin/);
    await expect(refusal).rejects.not.toThrow(/rewind|reset the integrated branch/);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(resolution);
  });

  it('asks for a --push run when a new conflict needs a review while the earlier one is kept, then opens it', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const second = commitOn('generated', [apiFile('v2', 'v0')], 'build 2');
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await expect(
      service.integrate(chainRequest({ isPushing: false, committedGenerated: second }), collector),
    ).rejects.toThrow(/stainlex build --integrate --push/);
    collector = new DiagnosticCollector(diagnosticCatalogue);

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/ConflictPrOpened']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(resolution);
    expect(git(remotePath, ['rev-parse', 'generated--merge-conflict'])).toBe(second);
    expect(git(remotePath, ['rev-parse', 'integrated--merge-conflict^1'])).toBe(resolution);
    assertNoBlindForce();
  });

  it('names git fetch when origin force-pushed a review branch, and moves nothing', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const openingMerge = git(repositoryPath, ['rev-parse', 'integrated--merge-conflict']);
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    git(remotePath, ['update-ref', 'refs/heads/integrated--merge-conflict', openingMerge]);
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);

    const refusal = service.integrate(chainRequest(), collector);

    await expect(refusal).rejects.toBeInstanceOf(RemoteBranchRewoundException);
    await expect(refusal).rejects.toThrow(/git fetch origin/);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(git(remotePath, ['rev-parse', 'integrated--merge-conflict'])).toBe(openingMerge);
  });
});
