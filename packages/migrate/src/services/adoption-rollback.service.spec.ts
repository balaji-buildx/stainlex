import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import {
  ExtraFilesUpdaterService,
  ImplicitVersionFilesService,
  ReleaseConfigService,
  ReleaseJsonService,
  ReleaseManifestService,
} from '@stainlex/release';
import {
  ForgeRequestFailedException,
  GitBranchService,
  GitCommandFailedException,
  GithubGitHost,
  GitRepositoryService,
  type IGithubHostSettings,
  type IReviewRequest,
  type IReviewRequestHost,
  ReviewRequestState,
} from '@stainlex/repo';
import { YamlSourceService } from '@stainlex/source-positions';
import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  findPushArguments,
  listForcedPushArguments,
} from '../../../../test/support/forced-push-arguments.mjs';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../../../../test/support/scripted-github-api.mjs';
import { AdoptionRevertConflictException } from '../exceptions/adoption-revert-conflict.exception.js';
import { AdoptionAlreadyRevertedException } from '../exceptions/adoption-already-reverted.exception.js';
import { AdoptionGeneratedMovedException } from '../exceptions/adoption-generated-moved.exception.js';
import { AdoptionRevertBranchTakenException } from '../exceptions/adoption-revert-branch-taken.exception.js';
import type { IAdoptionIntegration } from '../interfaces/i-adoption-integration.js';
import type { IAdoptionRollbackRequest } from '../interfaces/i-adoption-rollback-request.js';
import { AdoptionReleasePathService } from './adoption-release-path.service.js';
import { AdoptionRollbackService } from './adoption-rollback.service.js';
import { AdoptionWorkspaceService } from './adoption-workspace.service.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-adoption-rollback-'));

/** Runs git as the spawn runner does, and records every argument list. */
class RecordingRunner extends SpawnProcessRunner {
  readonly calls: Array<readonly string[]> = [];

  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.calls.push(request.args);
    return super.run(request);
  }
}

/** One scenario: the SDK's bare remote, a clone of it with `origin`, and step 5's commits. */
interface IPushedAdoption {
  /** The bare remote, refusing non-fast-forward updates. */
  remotePath: string;
  /** The clone the rollback runs in. */
  clonePath: string;
  /** G0, G1, N0 and N1. */
  integration: IAdoptionIntegration;
}

/**
 * Runs git with an empty environment and a fixed identity.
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
  git(repositoryPath, 'commit', '--quiet', '-m', message);
  return git(repositoryPath, 'rev-parse', 'HEAD');
}

/**
 * Builds the state `--push` leaves: G0 then G1 on the remote's `generated`, N0 on its `next`, and
 * N1 (G1 picked onto N0) on its `stainlex/adopt`.
 *
 * @param name - the scenario's directory prefix.
 * @returns the remote, the clone and the commits.
 */
function createPushedAdoption(name: string): IPushedAdoption {
  const remotePath = join(scratchDirectory, `${name}.git`);
  mkdirSync(remotePath);
  git(remotePath, 'init', '--quiet', '--bare', '--initial-branch=generated');
  git(remotePath, 'config', 'receive.denyNonFastForwards', 'true');
  const clonePath = join(scratchDirectory, name);
  mkdirSync(clonePath);
  git(clonePath, 'init', '--quiet', '--initial-branch=generated');
  git(clonePath, 'remote', 'add', 'origin', remotePath);
  const g0 = commitFiles(
    clonePath,
    { 'src/client.ts': 'export const a = 1;\n' },
    'chore: generated',
  );
  git(clonePath, 'checkout', '--quiet', '-b', 'next');
  const n0 = commitFiles(clonePath, { 'src/custom.ts': 'export const c = 1;\n' }, 'feat: custom');
  git(clonePath, 'checkout', '--quiet', 'generated');
  const g1 = commitFiles(
    clonePath,
    { 'src/client.ts': 'export const a = 1; // stainlex\n' },
    'chore(internal): adopt stainlex generator',
  );
  git(clonePath, 'checkout', '--quiet', '-b', 'stainlex/adopt', n0);
  git(clonePath, 'cherry-pick', g1);
  const n1 = git(clonePath, 'rev-parse', 'HEAD');
  git(clonePath, 'checkout', '--quiet', '--detach');
  git(clonePath, 'push', '--quiet', 'origin', 'generated', 'next', 'stainlex/adopt');
  const integration: IAdoptionIntegration = {
    baseGenerated: g0,
    adoptedGenerated: g1,
    baseIntegrated: n0,
    adoptedIntegrated: n1,
    conflict: null,
    resolvedPaths: [],
  };
  return { remotePath, clonePath, integration };
}

let api: IScriptedGithubApi;
let host: GithubGitHost;

/** The scripted API's settings, shared by every host the spec builds. */
let hostSettings: IGithubHostSettings;

/**
 * GitHub, with every `stainlex/adopt` PR read back as merged: the scripted API cannot merge, so
 * this stands in for a squash or rebase merge, after which N1 is not reachable from `next`.
 */
class MergedAdoptionHost extends GithubGitHost {
  override async listReviewRequests(head: string): Promise<readonly IReviewRequest[]> {
    const listed = await super.listReviewRequests(head);
    return listed.map((request) => ({ ...request, state: ReviewRequestState.merged }));
  }
}

/** GitHub, with every `stainlex/revert-adopt` PR read back as merged: the rollback has finished. */
class MergedRevertHost extends GithubGitHost {
  override async listReviewRequests(head: string): Promise<readonly IReviewRequest[]> {
    const listed = await super.listReviewRequests(head);
    return listed.map((request) =>
      request.head === 'stainlex/revert-adopt'
        ? { ...request, state: ReviewRequestState.merged }
        : request,
    );
  }
}

/** GitHub, also holding a merged `stainlex/revert-adopt` PR from an earlier cycle, with another head. */
class EarlierRevertHost extends GithubGitHost {
  override async listReviewRequests(head: string): Promise<readonly IReviewRequest[]> {
    const listed = await super.listReviewRequests(head);
    if (head !== 'stainlex/revert-adopt') {
      return listed;
    }
    const earlier: IReviewRequest = {
      head,
      base: 'next',
      title: 'chore(internal): revert stainlex adoption',
      body: 'An earlier rollback.',
      id: '98',
      url: null,
      reviewers: [],
      state: ReviewRequestState.merged,
      headCommit: 'e'.repeat(40),
      createdAt: null,
    };
    return [earlier, ...listed];
  }
}

/**
 * Runs git as the spawn runner does, but fails `git revert`, then every ref transaction after it,
 * so the revert branch's cleanup fails too.
 */
class FailingRevertRunner extends SpawnProcessRunner {
  private hasRevertFailed = false;

  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    const isRevert = request.args.includes('revert');
    const isRefUpdate = request.args.includes('update-ref');
    if (!isRevert && !(this.hasRevertFailed && isRefUpdate)) {
      return super.run(request);
    }
    this.hasRevertFailed = true;
    const stderr = isRevert ? 'fatal: revert broke\n' : 'fatal: cleanup broke\n';
    return Promise.resolve({
      exitCode: 128,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr,
      output: stderr,
      outputHead: stderr,
      outputChars: stderr.length,
      isOutputCut: false,
    });
  }
}

/** Runs git as the spawn runner does, but fails the first push as a dropped connection would. */
class FailingPushRunner extends SpawnProcessRunner {
  private hasFailed = false;

  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    if (this.hasFailed || findPushArguments(request.args) === null) {
      return super.run(request);
    }
    this.hasFailed = true;
    const stderr = 'fatal: the remote end hung up unexpectedly\n';
    return Promise.resolve({
      exitCode: 128,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr,
      output: stderr,
      outputHead: stderr,
      outputChars: stderr.length,
      isOutputCut: false,
    });
  }
}

/** GitHub, also holding a merged `stainlex/adopt` PR from an earlier adoption, with another head. */
class EarlierAdoptionHost extends GithubGitHost {
  override async listReviewRequests(head: string): Promise<readonly IReviewRequest[]> {
    const earlier: IReviewRequest = {
      head,
      base: 'next',
      title: 'chore(internal): adopt stainlex generator',
      body: 'An earlier adoption.',
      id: '99',
      url: null,
      reviewers: [],
      state: ReviewRequestState.merged,
      headCommit: 'f'.repeat(40),
      createdAt: null,
    };
    return [earlier, ...(await super.listReviewRequests(head))];
  }
}

/**
 * Builds the workspace service over the real release services.
 *
 * @param gitRepositoryService - runs every git command.
 * @returns the service.
 */
function createWorkspaceService(
  gitRepositoryService: GitRepositoryService,
): AdoptionWorkspaceService {
  const json = new ReleaseJsonService();
  const yamlSourceService = new YamlSourceService();
  return new AdoptionWorkspaceService({
    gitRepositoryService,
    adoptionReleasePathService: new AdoptionReleasePathService({
      gitRepositoryService,
      releaseManifestService: new ReleaseManifestService(json),
      releaseConfigService: new ReleaseConfigService(json, yamlSourceService),
      extraFilesUpdaterService: new ExtraFilesUpdaterService(json, yamlSourceService),
      implicitVersionFilesService: new ImplicitVersionFilesService(
        json,
        new ExtraFilesUpdaterService(json, yamlSourceService),
      ),
      createCollector: (): DiagnosticCollector => new DiagnosticCollector(diagnosticCatalogue),
    }),
  });
}

/**
 * Builds the service over a runner and a review host.
 *
 * @param runner - runs every git command.
 * @param reviewRequestHost - the forge; the scripted GitHub API by default.
 * @returns the service.
 */
function createService(
  runner: IProcessRunner,
  reviewRequestHost: IReviewRequestHost = host,
): AdoptionRollbackService {
  const gitRepositoryService = new GitRepositoryService(runner, gitExecutable);
  return new AdoptionRollbackService({
    adoptionWorkspaceService: createWorkspaceService(gitRepositoryService),
    gitRepositoryService,
    gitBranchService: new GitBranchService(runner, gitExecutable),
    reviewRequestHost,
  });
}

/**
 * Builds the request for a scenario.
 *
 * @param adoption - the scenario.
 * @returns the request.
 */
function createRequest(adoption: IPushedAdoption): IAdoptionRollbackRequest {
  return {
    repositoryPath: adoption.clonePath,
    remote: 'origin',
    integratedBranch: 'next',
    integration: adoption.integration,
  };
}

/**
 * Reads where the bare remote has a branch, as GitHub serves a pull request's head.
 *
 * @param remotePath - the bare remote.
 * @param branch - the branch's name.
 * @returns its tip, or the all-zero id when the remote has no such branch.
 */
function readRemoteTip(remotePath: string, branch: string): string {
  const child = spawnSync(
    gitExecutable,
    ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`],
    { cwd: remotePath, env: {}, encoding: 'utf8' },
  );
  return child.status === 0 ? child.stdout.trim() : '0'.repeat(40);
}

/**
 * Opens the adoption PR the way `--push` does, its head following the remote's branch.
 *
 * @param remotePath - the scenario's bare remote.
 */
async function openAdoptionRequest(remotePath: string): Promise<void> {
  api.trackBranchTips((branch) => readRemoteTip(remotePath, branch));
  await host.openReviewRequest({
    head: 'stainlex/adopt',
    base: 'next',
    title: 'chore(internal): adopt stainlex generator',
    body: 'Adoption.',
  });
}

/**
 * Asserts the remote's `generated` is one fast-forward past G1, holding G0's tree.
 *
 * @param adoption - the scenario.
 */
function expectGeneratedRestored(adoption: IPushedAdoption): void {
  const { remotePath, integration } = adoption;
  const tip = git(remotePath, 'rev-parse', 'generated');
  expect(git(remotePath, 'rev-list', '--parents', '-n', '1', tip)).toBe(
    `${tip} ${integration.adoptedGenerated}`,
  );
  expect(git(remotePath, 'rev-parse', `${tip}^{tree}`)).toBe(
    git(remotePath, 'rev-parse', `${integration.baseGenerated}^{tree}`),
  );
  expect(git(remotePath, 'log', '-1', '--format=%s', tip)).toBe(
    'chore(internal): revert stainlex adoption',
  );
}

/** Rolls back before `--push`: a scratch clone is made from the user's repository and deleted. */
async function rollBackBeforePush(): Promise<void> {
  const { clonePath: sourcePath, remotePath } = createPushedAdoption('before-push');
  const refsBefore = git(sourcePath, 'for-each-ref', '--format=%(refname) %(objectname)');
  const remoteRefsBefore = git(remotePath, 'for-each-ref', '--format=%(refname) %(objectname)');
  const startDirectory = join(scratchDirectory, 'start');
  mkdirSync(startDirectory);
  const service = createService(new SpawnProcessRunner());
  const workspace = await createWorkspaceService(
    new GitRepositoryService(new SpawnProcessRunner(), gitExecutable),
  ).createScratchClone({ sourcePath, startDirectory, configRepositoryPath: null });

  await service.discardWorkspace(workspace);

  expect(existsSync(workspace.clonePath)).toBe(false);
  expect(git(sourcePath, 'for-each-ref', '--format=%(refname) %(objectname)')).toBe(refsBefore);
  expect(git(remotePath, 'for-each-ref', '--format=%(refname) %(objectname)')).toBe(
    remoteRefsBefore,
  );
}

/** Rolls back after `--push` with the adoption PR still open. */
async function rollBackBeforeMerge(): Promise<void> {
  const adoption = createPushedAdoption('before-merge');
  await openAdoptionRequest(adoption.remotePath);

  const rollback = await createService(new SpawnProcessRunner()).revertPushed(
    createRequest(adoption),
  );

  expectGeneratedRestored(adoption);
  expect(rollback.closedRequest?.state).toBe(ReviewRequestState.closed);
  expect(api.listPulls('o', 'r').map((pull) => pull.state)).toEqual(['closed']);
  expect(rollback.revertRequest).toBeNull();
  expect(git(adoption.remotePath, 'rev-parse', 'next')).toBe(adoption.integration.baseIntegrated);
  expect(git(adoption.remotePath, 'branch', '--list', 'stainlex/adopt')).toBe('');
}

/**
 * Merges the adoption by fast-forwarding `next` to N1, then rolls back once: the revert branch and
 * its PR (number 2) exist.
 *
 * @param name - the scenario's directory prefix.
 * @returns the scenario.
 */
async function rollBackMergedOnce(name: string): Promise<IPushedAdoption> {
  const adoption = createPushedAdoption(name);
  const { clonePath, remotePath, integration } = adoption;
  await openAdoptionRequest(remotePath);
  git(
    clonePath,
    'push',
    '--quiet',
    'origin',
    `${integration.adoptedIntegrated ?? ''}:refs/heads/next`,
  );
  await createService(new SpawnProcessRunner()).revertPushed(createRequest(adoption));
  return adoption;
}

/** Rolls back after the adoption PR merged and a custom commit followed it. */
async function rollBackAfterMerge(): Promise<void> {
  const adoption = createPushedAdoption('after-merge');
  const { clonePath, remotePath, integration } = adoption;
  await openAdoptionRequest(remotePath);
  git(clonePath, 'checkout', '--quiet', '-B', 'next', integration.adoptedIntegrated ?? '');
  commitFiles(clonePath, { 'src/later.ts': 'export const later = 1;\n' }, 'feat: after adoption');
  git(clonePath, 'push', '--quiet', 'origin', 'next');
  git(clonePath, 'checkout', '--quiet', '--detach');

  const rollback = await createService(new SpawnProcessRunner()).revertPushed(
    createRequest(adoption),
  );

  expectGeneratedRestored(adoption);
  const revertTip = git(remotePath, 'rev-parse', 'stainlex/revert-adopt');
  expect(rollback.integratedRevert).toBe(revertTip);
  expect(git(remotePath, 'rev-parse', `${revertTip}^`)).toBe(git(remotePath, 'rev-parse', 'next'));
  expect(git(remotePath, 'show', `${revertTip}:src/client.ts`)).toBe('export const a = 1;');
  expect(git(remotePath, 'show', `${revertTip}:src/later.ts`)).toBe('export const later = 1;');
  expect(rollback.revertRequest).toMatchObject({ head: 'stainlex/revert-adopt', base: 'next' });
  expect(rollback.closedRequest).toBeNull();
}

beforeEach(async () => {
  api = await startScriptedGithubApi();
  hostSettings = {
    owner: 'o',
    repository: 'r',
    tokenInput: 'token',
    environmentToken: undefined,
    apiBaseUrl: api.origin,
    uploadBaseUrl: api.origin,
  };
  host = new GithubGitHost(hostSettings);
});

afterEach(async () => {
  await api.stop();
});

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('AdoptionRollbackService', () => {
  it.each([
    ['deleting the scratch clone before --push', rollBackBeforePush],
    ['a fast-forward revert commit, closing the open adoption PR', rollBackBeforeMerge],
    ['a fast-forward revert commit and a revert PR after the merge', rollBackAfterMerge],
  ])("restores G0's tree on generated by %s", async (_path, rollBack) => {
    await rollBack();
  });

  it('builds no --force, --force-with-lease or + refspec', async () => {
    const runner = new RecordingRunner();
    const beforeMerge = createPushedAdoption('no-force-open');
    await openAdoptionRequest(beforeMerge.remotePath);
    await createService(runner).revertPushed(createRequest(beforeMerge));
    const afterMerge = createPushedAdoption('no-force-merged');
    git(
      afterMerge.remotePath,
      'update-ref',
      'refs/heads/next',
      afterMerge.integration.adoptedIntegrated ?? '',
    );
    await createService(runner).revertPushed(createRequest(afterMerge));

    const pushes = runner.calls
      .map((args) => findPushArguments(args))
      .filter((args) => args !== null);
    // Before the merge: the revert push, then the review branch's delete; after it: one push.
    expect(pushes.length).toBe(3);
    expect(pushes[1]).toEqual([
      'push',
      '--atomic',
      'origin',
      '--delete',
      'refs/heads/stainlex/adopt',
    ]);
    for (const args of pushes) {
      expect(args.filter((arg) => arg.startsWith('--force') || arg === '--mirror')).toEqual([]);
      expect(args.filter((arg) => /^-[A-Za-z]*f[A-Za-z]*$/u.test(arg))).toEqual([]);
      expect(args.filter((arg) => arg.startsWith('+'))).toEqual([]);
      expect(args.filter((arg) => arg.startsWith('refs/heads/')).length).toBeGreaterThan(0);
      expect(listForcedPushArguments(args)).toEqual([]);
    }
  });

  it('leaves a stainlex/adopt a reviewer moved past N1 when it closes the PR', async () => {
    const adoption = createPushedAdoption('reviewer-moved');
    const { clonePath, remotePath, integration } = adoption;
    git(clonePath, 'checkout', '--quiet', 'stainlex/adopt');
    const reviewerCommit = commitFiles(clonePath, { 'src/review.ts': 'export {};\n' }, 'fix: r');
    git(clonePath, 'push', '--quiet', 'origin', 'stainlex/adopt');
    git(clonePath, 'checkout', '--quiet', '--detach');
    await openAdoptionRequest(remotePath);

    const rollback = await createService(new SpawnProcessRunner()).revertPushed(
      createRequest(adoption),
    );

    expect(rollback.closedRequest).toBeNull();
    expect(git(remotePath, 'rev-parse', 'stainlex/adopt')).toBe(reviewerCommit);
    expect(git(remotePath, 'rev-parse', 'next')).toBe(integration.baseIntegrated);
    expectGeneratedRestored(adoption);
  });

  it('refuses a remote generated past G1, pushing nothing', async () => {
    const adoption = createPushedAdoption('moved');
    const { clonePath, remotePath } = adoption;
    git(clonePath, 'checkout', '--quiet', 'generated');
    const later = commitFiles(clonePath, { 'src/g2.ts': 'export {};\n' }, 'chore: G2');
    git(clonePath, 'push', '--quiet', 'origin', 'generated');
    git(clonePath, 'checkout', '--quiet', '--detach');

    const refusal = await createService(new SpawnProcessRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(AdoptionGeneratedMovedException);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(later);
  });

  it('refuses a local generated past G1 after the merge before any commit, pushing nothing', async () => {
    const adoption = createPushedAdoption('local-moved');
    const { clonePath, remotePath, integration } = adoption;
    git(remotePath, 'update-ref', 'refs/heads/next', integration.adoptedIntegrated ?? '');
    git(clonePath, 'checkout', '--quiet', 'generated');
    const unpushed = commitFiles(clonePath, { 'src/g2.ts': 'export {};\n' }, 'chore: unpushed G2');
    git(clonePath, 'checkout', '--quiet', '--detach');

    const refusal = await createService(new SpawnProcessRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(AdoptionGeneratedMovedException);
    expect(git(clonePath, 'branch', '--list', 'stainlex/revert-adopt')).toBe('');
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(unpushed);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
    expect(git(remotePath, 'branch', '--list', 'stainlex/revert-adopt')).toBe('');
  });

  it('refuses a revert that conflicts with the integrated tip, pushing nothing', async () => {
    const adoption = createPushedAdoption('clash');
    const { clonePath, remotePath, integration } = adoption;
    git(clonePath, 'checkout', '--quiet', '-B', 'next', integration.adoptedIntegrated ?? '');
    const later = commitFiles(clonePath, { 'src/client.ts': 'export const a = 2;\n' }, 'fix: a');
    git(clonePath, 'push', '--quiet', 'origin', 'next');
    git(clonePath, 'checkout', '--quiet', '--detach');

    const refusal = await createService(new SpawnProcessRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(AdoptionRevertConflictException);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
    expect(git(remotePath, 'rev-parse', 'next')).toBe(later);
    expect(git(clonePath, 'branch', '--list', 'stainlex/revert-adopt')).toBe('');
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
  });

  it('finishes on a re-run after closing the adoption PR failed once', async () => {
    const adoption = createPushedAdoption('resume-close');
    const { remotePath, integration } = adoption;
    await openAdoptionRequest(remotePath);
    api.scriptFailure({
      method: 'PATCH',
      path: '/repos/o/r/pulls/1',
      status: 500,
      message: 'down',
    });
    const service = createService(new SpawnProcessRunner());

    const failure = await service
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);
    const rollback = await service.revertPushed(createRequest(adoption));

    expect(failure).toBeInstanceOf(ForgeRequestFailedException);
    expectGeneratedRestored(adoption);
    expect(
      git(remotePath, 'rev-list', '--count', `${integration.adoptedGenerated}..generated`),
    ).toBe('1');
    expect(rollback.closedRequest?.state).toBe(ReviewRequestState.closed);
    expect(api.listPulls('o', 'r').map((pull) => pull.state)).toEqual(['closed']);
  });

  it('finishes on a re-run after opening the revert PR failed once, with no second revert', async () => {
    const adoption = createPushedAdoption('resume-open');
    const { clonePath, remotePath, integration } = adoption;
    await openAdoptionRequest(remotePath);
    git(
      clonePath,
      'push',
      '--quiet',
      'origin',
      `${integration.adoptedIntegrated ?? ''}:refs/heads/next`,
    );
    api.scriptFailure({ method: 'POST', path: '/repos/o/r/pulls', status: 500, message: 'down' });
    const service = createService(new SpawnProcessRunner());

    const failure = await service
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);
    const generatedAfterFailure = git(remotePath, 'rev-parse', 'generated');
    const revertAfterFailure = git(remotePath, 'rev-parse', 'stainlex/revert-adopt');
    const rollback = await service.revertPushed(createRequest(adoption));
    const again = await service.revertPushed(createRequest(adoption));

    expect(failure).toBeInstanceOf(ForgeRequestFailedException);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(generatedAfterFailure);
    expect(git(remotePath, 'rev-parse', 'stainlex/revert-adopt')).toBe(revertAfterFailure);
    expectGeneratedRestored(adoption);
    expect(rollback).toMatchObject({
      generatedRevert: generatedAfterFailure,
      integratedRevert: revertAfterFailure,
    });
    expect(again.revertRequest?.id).toBe(rollback.revertRequest?.id);
    const revertPulls = api
      .listPulls('o', 'r')
      .filter((pull) => pull.head.ref === 'stainlex/revert-adopt');
    expect(revertPulls).toHaveLength(1);
  });

  it('reverts a squash-merged adoption through the merged PR state, keeping later commits', async () => {
    const adoption = createPushedAdoption('squashed');
    const { clonePath, remotePath, integration } = adoption;
    await openAdoptionRequest(remotePath);
    git(clonePath, 'checkout', '--quiet', '-B', 'next', integration.baseIntegrated);
    git(clonePath, 'checkout', integration.adoptedIntegrated ?? '', '--', '.');
    commitFiles(clonePath, {}, 'chore(internal): adopt stainlex generator (#1)');
    commitFiles(clonePath, { 'src/later.ts': 'export const later = 1;\n' }, 'feat: after adoption');
    git(clonePath, 'push', '--quiet', 'origin', 'next');
    git(clonePath, 'checkout', '--quiet', '--detach');

    const rollback = await createService(
      new SpawnProcessRunner(),
      new MergedAdoptionHost(hostSettings),
    ).revertPushed(createRequest(adoption));

    expectGeneratedRestored(adoption);
    const revertTip = git(remotePath, 'rev-parse', 'stainlex/revert-adopt');
    expect(git(remotePath, 'rev-parse', `${revertTip}^`)).toBe(
      git(remotePath, 'rev-parse', 'next'),
    );
    expect(git(remotePath, 'show', `${revertTip}:src/client.ts`)).toBe('export const a = 1;');
    expect(git(remotePath, 'show', `${revertTip}:src/later.ts`)).toBe('export const later = 1;');
    expect(rollback.revertRequest).toMatchObject({ head: 'stainlex/revert-adopt', base: 'next' });
  });

  it('ignores a merged stainlex/adopt PR whose head is not N1', async () => {
    const adoption = createPushedAdoption('earlier');
    await openAdoptionRequest(adoption.remotePath);

    const rollback = await createService(
      new SpawnProcessRunner(),
      new EarlierAdoptionHost(hostSettings),
    ).revertPushed(createRequest(adoption));

    expect(rollback).toMatchObject({ integratedRevert: null, revertRequest: null });
    expect(rollback.closedRequest?.state).toBe(ReviewRequestState.closed);
    expect(readRemoteTip(adoption.remotePath, 'stainlex/revert-adopt')).toBe('0'.repeat(40));
  });

  it('refuses a stainlex/revert-adopt that is not this adoption revert, pushing nothing', async () => {
    const adoption = createPushedAdoption('taken');
    const { clonePath, remotePath, integration } = adoption;
    const n1 = integration.adoptedIntegrated ?? '';
    git(clonePath, 'push', '--quiet', 'origin', `${n1}:refs/heads/next`);
    git(
      clonePath,
      'push',
      '--quiet',
      'origin',
      `${integration.baseIntegrated}:refs/heads/stainlex/revert-adopt`,
    );

    const refusal = await createService(new SpawnProcessRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(AdoptionRevertBranchTakenException);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
  });

  it('finishes as a no-op once the revert PR merged, making no new revert', async () => {
    const adoption = await rollBackMergedOnce('finished-pr');
    const { remotePath } = adoption;
    const refsBefore = git(remotePath, 'for-each-ref', '--format=%(refname) %(objectname)');
    const pullsBefore = api.listPulls('o', 'r').length;

    const rollback = await createService(
      new SpawnProcessRunner(),
      new MergedRevertHost(hostSettings),
    ).revertPushed(createRequest(adoption));

    expect(rollback).toMatchObject({
      isFinished: true,
      integratedRevert: null,
      revertRequest: null,
    });
    expect(git(remotePath, 'for-each-ref', '--format=%(refname) %(objectname)')).toBe(refsBefore);
    expect(api.listPulls('o', 'r')).toHaveLength(pullsBefore);
  });

  it('finishes as a no-op once the integrated tip carries the revert of N1', async () => {
    const adoption = await rollBackMergedOnce('finished-tip');
    const { remotePath } = adoption;
    const revertTip = git(remotePath, 'rev-parse', 'stainlex/revert-adopt');
    git(remotePath, 'update-ref', 'refs/heads/next', revertTip);
    git(remotePath, 'branch', '--delete', '--force', 'stainlex/revert-adopt');
    const refsBefore = git(remotePath, 'for-each-ref', '--format=%(refname) %(objectname)');

    const rollback = await createService(new SpawnProcessRunner()).revertPushed(
      createRequest(adoption),
    );

    expect(rollback).toMatchObject({
      isFinished: true,
      integratedRevert: null,
      revertRequest: null,
    });
    expect(git(remotePath, 'for-each-ref', '--format=%(refname) %(objectname)')).toBe(refsBefore);
  });

  it("raises AlreadyReverted when N1's change is already gone, deleting its branch", async () => {
    const adoption = createPushedAdoption('empty-revert');
    const { clonePath, remotePath, integration } = adoption;
    git(clonePath, 'checkout', '--quiet', '-B', 'next', integration.adoptedIntegrated ?? '');
    git(clonePath, 'revert', '--no-edit', integration.adoptedIntegrated ?? '');
    git(clonePath, 'push', '--quiet', 'origin', 'next');
    git(clonePath, 'checkout', '--quiet', '--detach');

    const failure = await createService(new SpawnProcessRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AdoptionAlreadyRevertedException);
    expect(git(clonePath, 'branch', '--list', 'stainlex/revert-adopt')).toBe('');
    expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
  });

  it('pushes the revert branch again after the remote deleted it, past a stale tracking ref', async () => {
    const adoption = await rollBackMergedOnce('stale-ref');
    const { clonePath, remotePath } = adoption;
    const revertTip = git(remotePath, 'rev-parse', 'stainlex/revert-adopt');
    await host.closeReviewRequest('2');
    git(remotePath, 'branch', '--delete', '--force', 'stainlex/revert-adopt');
    expect(git(clonePath, 'rev-parse', 'refs/remotes/origin/stainlex/revert-adopt')).toBe(
      revertTip,
    );

    const rollback = await createService(new SpawnProcessRunner()).revertPushed(
      createRequest(adoption),
    );

    expect(git(remotePath, 'rev-parse', 'stainlex/revert-adopt')).toBe(revertTip);
    expect(rollback.integratedRevert).toBe(revertTip);
    expect(rollback.revertRequest).toMatchObject({ id: '3', head: 'stainlex/revert-adopt' });
  });

  it("refuses a marked generated revert whose tree is not G0's, pushing nothing", async () => {
    const adoption = createPushedAdoption('wrong-tree');
    const { clonePath, remotePath, integration } = adoption;
    git(clonePath, 'checkout', '--quiet', 'generated');
    const forged = commitFiles(
      clonePath,
      { 'src/client.ts': 'export const a = 3;\n' },
      `chore(internal): revert stainlex adoption\n\nStainlex-Adoption-Revert: ${integration.adoptedGenerated}`,
    );
    git(clonePath, 'push', '--quiet', 'origin', 'generated');
    git(clonePath, 'checkout', '--quiet', '--detach');

    const refusal = await createService(new SpawnProcessRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(AdoptionGeneratedMovedException);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(forged);
  });

  it('pushes the local revert on a re-run after the push failed', async () => {
    const adoption = createPushedAdoption('push-failed');
    const { clonePath, remotePath, integration } = adoption;
    await openAdoptionRequest(remotePath);

    const failure = await createService(new FailingPushRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);
    const localRevert = git(clonePath, 'rev-parse', 'generated');
    const rollback = await createService(new SpawnProcessRunner()).revertPushed(
      createRequest(adoption),
    );

    expect(failure).toBeInstanceOf(GitCommandFailedException);
    expect(localRevert).not.toBe(integration.adoptedGenerated);
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(localRevert);
    expect(rollback.generatedRevert).toBe(localRevert);
    expectGeneratedRestored(adoption);
    expect(api.listPulls('o', 'r').map((pull) => pull.state)).toEqual(['closed']);
  });
  it('ignores a merged stainlex/revert-adopt PR from an earlier cycle and reverts N1', async () => {
    const adoption = createPushedAdoption('earlier-revert');
    const { clonePath, remotePath, integration } = adoption;
    await openAdoptionRequest(remotePath);
    git(
      clonePath,
      'push',
      '--quiet',
      'origin',
      `${integration.adoptedIntegrated ?? ''}:refs/heads/next`,
    );

    const rollback = await createService(
      new SpawnProcessRunner(),
      new EarlierRevertHost(hostSettings),
    ).revertPushed(createRequest(adoption));

    expect(rollback.isFinished).toBe(false);
    expect(rollback.integratedRevert).toBe(git(remotePath, 'rev-parse', 'stainlex/revert-adopt'));
    expect(rollback.revertRequest).toMatchObject({ head: 'stainlex/revert-adopt', base: 'next' });
  });

  it('keeps the revert failure when the cleanup of its branch fails too', async () => {
    const adoption = createPushedAdoption('cleanup-fails');
    const { clonePath, remotePath, integration } = adoption;
    git(
      clonePath,
      'push',
      '--quiet',
      'origin',
      `${integration.adoptedIntegrated ?? ''}:refs/heads/next`,
    );

    const failure = await createService(new FailingRevertRunner())
      .revertPushed(createRequest(adoption))
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(GitCommandFailedException);
    const original = failure instanceof Error ? failure : null;
    expect(original?.message).toContain('revert broke');
    const cleanupFailure = original?.cause;
    expect(cleanupFailure).toBeInstanceOf(GitCommandFailedException);
    expect(cleanupFailure instanceof Error ? cleanupFailure.message : '').toContain(
      'cleanup broke',
    );
    expect(git(remotePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
  });
});
