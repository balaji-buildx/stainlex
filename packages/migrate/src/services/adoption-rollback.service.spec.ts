import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import {
  ExtraFilesUpdaterService,
  ReleaseConfigService,
  ReleaseJsonService,
  ReleaseManifestService,
} from '@stainlex/release';
import {
  GitBranchService,
  GithubGitHost,
  GitRepositoryService,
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
import { AdoptionGeneratedMovedException } from '../exceptions/adoption-generated-moved.exception.js';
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
      createCollector: (): DiagnosticCollector => new DiagnosticCollector(diagnosticCatalogue),
    }),
  });
}

/**
 * Builds the service over a runner and the scripted GitHub API.
 *
 * @param runner - runs every git command.
 * @returns the service.
 */
function createService(runner: IProcessRunner): AdoptionRollbackService {
  const gitRepositoryService = new GitRepositoryService(runner, gitExecutable);
  return new AdoptionRollbackService({
    adoptionWorkspaceService: createWorkspaceService(gitRepositoryService),
    gitRepositoryService,
    gitBranchService: new GitBranchService(runner, gitExecutable),
    reviewRequestHost: host,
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

/** Opens the adoption PR the way `--push` does. */
async function openAdoptionRequest(): Promise<void> {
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
  const { clonePath: sourcePath, integration } = createPushedAdoption('before-push');
  git(sourcePath, 'branch', '--force', 'generated', integration.baseGenerated);
  const startDirectory = join(scratchDirectory, 'start');
  mkdirSync(startDirectory);
  const service = createService(new SpawnProcessRunner());
  const workspace = await createWorkspaceService(
    new GitRepositoryService(new SpawnProcessRunner(), gitExecutable),
  ).createScratchClone({ sourcePath, startDirectory, configRepositoryPath: null });

  await service.discardWorkspace(workspace);

  expect(existsSync(workspace.clonePath)).toBe(false);
  expect(git(sourcePath, 'rev-parse', 'generated^{tree}')).toBe(
    git(sourcePath, 'rev-parse', `${integration.baseGenerated}^{tree}`),
  );
}

/** Rolls back after `--push` with the adoption PR still open. */
async function rollBackBeforeMerge(): Promise<void> {
  const adoption = createPushedAdoption('before-merge');
  await openAdoptionRequest();

  const rollback = await createService(new SpawnProcessRunner()).revertPushed(
    createRequest(adoption),
  );

  expectGeneratedRestored(adoption);
  expect(rollback.closedRequest?.state).toBe(ReviewRequestState.closed);
  expect(api.listPulls('o', 'r').map((pull) => pull.state)).toEqual(['closed']);
  expect(rollback.revertRequest).toBeNull();
  expect(git(adoption.remotePath, 'rev-parse', 'next')).toBe(adoption.integration.baseIntegrated);
}

/** Rolls back after the adoption PR merged and a custom commit followed it. */
async function rollBackAfterMerge(): Promise<void> {
  const adoption = createPushedAdoption('after-merge');
  const { clonePath, remotePath, integration } = adoption;
  await openAdoptionRequest();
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
  host = new GithubGitHost({
    owner: 'o',
    repository: 'r',
    tokenInput: 'token',
    environmentToken: undefined,
    apiBaseUrl: api.origin,
    uploadBaseUrl: api.origin,
  });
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
    await openAdoptionRequest();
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
    expect(pushes.length).toBe(2);
    for (const args of pushes) {
      expect(args.filter((arg) => arg.startsWith('--force') || arg === '--mirror')).toEqual([]);
      expect(args.filter((arg) => /^-[A-Za-z]*f[A-Za-z]*$/u.test(arg))).toEqual([]);
      expect(args.filter((arg) => arg.startsWith('+'))).toEqual([]);
      expect(args.filter((arg) => arg.startsWith('refs/heads/')).length).toBeGreaterThan(0);
      expect(listForcedPushArguments(args)).toEqual([]);
    }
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
});
