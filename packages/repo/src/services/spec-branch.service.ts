import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';

import type { IProcessRunner } from '@stainlex/writer-kit';

import { productionRemote } from '../constants/generated-commit.constant.js';
import { SpecBranchMovedException } from '../exceptions/spec-branch-moved.exception.js';
import { SpecPathInvalidException } from '../exceptions/spec-path-invalid.exception.js';
import type { ISpecBranchOutcome } from '../interfaces/i-spec-branch-outcome.js';
import type { ISpecBranchTips } from '../interfaces/i-spec-branch-tips.js';
import type { ISpecBranchRequest } from '../interfaces/i-spec-branch-request.js';
import { GitBranchService } from './git-branch.service.js';
import { GitCommandService } from './git-command.service.js';

/** The mode of a regular, non-executable file in a git tree. */
const regularFileMode = '100644';

/**
 * Puts a fetched spec on a sync branch for a spec pull request (F40 "Spec polling"; M6 task 592).
 *
 * @remarks
 * - The commit's tree is the base branch's tree with the spec replaced, so the pull request changes
 *   the spec and nothing else.
 * - The commit's parent is the sync branch's tip when `origin` has one, so a later change stacks on
 *   the open request. When the base branch has moved past that tip, the base tip is a second parent,
 *   so the sync branch contains the base and the pull request never reverts it.
 * - The sync branch only ever moves forward: the push names a commit and no `+`, so a remote that
 *   moved meanwhile rejects it (P5). The checkout, its index and `HEAD` are never touched; the tree
 *   is built in a throw-away index. Nothing is committed when the spec file's bytes already match
 *   the sync branch's, or the base's when there is no sync branch.
 * - A push the remote refuses because the branch moved raises `SpecBranchMovedException` and is never
 *   retried or forced. A spec equal to the base's while the sync branch holds another makes no commit
 *   and reports the branch as stale. Behaviour on a shallow clone (`actions/checkout`'s default depth
 *   of 1) is UNCONFIRMED: the merge-base reads here need the base and sync tips' history, which a
 *   shallow fetch may omit.
 * - Spec text is passed through git's standard input, so it must be valid UTF-8 (the caller checks).
 */
export class SpecBranchService {
  /** Runs each git command, isolated and with the fixed options. */
  private readonly commands: GitCommandService;

  /** Reads tips and ancestry. */
  private readonly branches: GitBranchService;

  /**
   * @param runner - runs each git command.
   * @param gitExecutable - the git to run: `git` from `PATH`, or an absolute path.
   */
  constructor(runner: IProcessRunner, gitExecutable: string) {
    this.commands = new GitCommandService(runner, gitExecutable);
    this.branches = new GitBranchService(runner, gitExecutable);
  }

  /**
   * Commits the spec onto the sync branch and pushes it.
   *
   * @param request - the clone, the branches, the spec's path and text, and the message.
   * @returns the commit pushed, or `null` when nothing was pushed because the spec file already has
   *   these bytes on the sync branch, or on the base branch when there is no sync branch; and whether
   *   the sync branch now holds a spec that differs from the base's. The decision compares the spec
   *   file alone, so a base branch that moved on other files never causes a commit. Also the sync
   *   branch's tip, and whether the branch is stale (the spec reverted to the base's text).
   * @throws SpecPathInvalidException when the spec's path is not a plain repo-relative path.
   * @throws SpecBranchMovedException when the remote refuses the push because the branch moved.
   * @throws GitCommandFailedException when `origin` has no base branch, git cannot run, or the
   *   push fails for another reason.
   */
  async pushSpec(request: ISpecBranchRequest): Promise<ISpecBranchOutcome> {
    const specPath = this.resolveSpecPath(request.specPath);
    const { repositoryPath, syncBranch } = request;
    const { baseTip, syncTip } = await this.fetchTips(request);
    const specBlob = await this.writeBlob(request);
    const heldBlob = await this.findBlob(repositoryPath, syncTip ?? baseTip, specPath);
    const baseBlob = await this.findBlob(repositoryPath, baseTip, specPath);
    if (specBlob === heldBlob) {
      const isChangePending = syncTip !== null && specBlob !== baseBlob;
      return { commit: null, isChangePending, syncTip, isSyncBranchStale: false };
    }
    if (specBlob === baseBlob) {
      return { commit: null, isChangePending: false, syncTip, isSyncBranchStale: true };
    }
    const commit = await this.createCommit(request, { baseTip, syncTip }, specPath, specBlob);
    await this.push(repositoryPath, syncBranch, commit);
    return {
      commit,
      isChangePending: specBlob !== baseBlob,
      syncTip: commit,
      isSyncBranchStale: false,
    };
  }

  /**
   * Fetches `origin` and reads where the base and sync branches stand.
   *
   * @throws GitCommandFailedException when `origin` has no base branch or git cannot run.
   */
  private async fetchTips(request: ISpecBranchRequest): Promise<ISpecBranchTips> {
    const { repositoryPath, baseBranch, syncBranch } = request;
    await this.commands.runSucceeding(repositoryPath, ['fetch', '--quiet', productionRemote], {});
    const baseTip = await this.commands.readSucceeding(repositoryPath, [
      'rev-parse',
      '--verify',
      `refs/remotes/${productionRemote}/${baseBranch}`,
    ]);
    const syncTip = await this.branches.findTip(
      repositoryPath,
      `refs/remotes/${productionRemote}/${syncBranch}`,
    );
    return { baseTip, syncTip };
  }

  /**
   * Builds the commit: the base tip's tree with the spec replaced, on the sync tip (and the base tip
   * when the base moved past it).
   *
   * @returns the commit's id; nothing is pushed.
   */
  private async createCommit(
    request: ISpecBranchRequest,
    tips: ISpecBranchTips,
    specPath: string,
    specBlob: string,
  ): Promise<string> {
    const { repositoryPath } = request;
    const { baseTip, syncTip } = tips;
    const tree = await this.writeTree(repositoryPath, baseTip, specPath, specBlob);
    const parents = await this.resolveParents(repositoryPath, baseTip, syncTip);
    return this.commands.readSucceeding(repositoryPath, [
      'commit-tree',
      tree,
      ...parents.flatMap((parent) => ['-p', parent]),
      '-m',
      this.commands.formatCommitMessage(request.message),
    ]);
  }

  /**
   * Pushes a commit to the sync branch with no `+`, so the remote only ever fast-forwards.
   *
   * @throws SpecBranchMovedException when the remote refuses the ref because it moved.
   * @throws GitCommandFailedException for any other failure.
   */
  private async push(repositoryPath: string, syncBranch: string, commit: string): Promise<void> {
    const pushArguments = [
      'push',
      '--quiet',
      productionRemote,
      `${commit}:refs/heads/${syncBranch}`,
    ];
    const outcome = await this.commands.runGit(repositoryPath, pushArguments, {});
    const isRefused =
      outcome.spawnError === null &&
      !outcome.timedOut &&
      outcome.exitCode !== 0 &&
      outcome.stderr.includes('[rejected]');
    if (isRefused) {
      throw new SpecBranchMovedException(repositoryPath, productionRemote, syncBranch);
    }
    this.commands.assertSucceeded(repositoryPath, pushArguments, outcome);
  }

  private resolveSpecPath(specPath: string): string {
    const normalised = posix.normalize(specPath.replaceAll('\\', '/'));
    const isPlain =
      normalised !== '.' &&
      !posix.isAbsolute(normalised) &&
      !/^[A-Za-z]:/.test(normalised) &&
      normalised.split('/').every((part) => part !== '..' && part.toLowerCase() !== '.git');
    if (!isPlain) {
      throw new SpecPathInvalidException(specPath);
    }
    return normalised;
  }

  /** The blob a commit holds at a path, or `null` when the commit has no file there. */
  private async findBlob(
    repositoryPath: string,
    commit: string,
    specPath: string,
  ): Promise<string | null> {
    const blobArguments = ['rev-parse', '--verify', '--quiet', `${commit}:${specPath}`];
    const outcome = await this.commands.runGit(repositoryPath, blobArguments, {});
    if (outcome.spawnError === null && !outcome.timedOut && outcome.exitCode === 1) {
      return null;
    }
    this.commands.assertSucceeded(repositoryPath, blobArguments, outcome);
    return outcome.stdout.trim();
  }

  private async writeBlob(request: ISpecBranchRequest): Promise<string> {
    const blobArguments = ['hash-object', '-w', '--stdin'];
    const outcome = await this.commands.runGit(
      request.repositoryPath,
      blobArguments,
      {},
      request.specText,
    );
    this.commands.assertSucceeded(request.repositoryPath, blobArguments, outcome);
    return outcome.stdout.trim();
  }

  private async resolveParents(
    repositoryPath: string,
    baseTip: string,
    syncTip: string | null,
  ): Promise<readonly string[]> {
    if (syncTip === null) {
      return [baseTip];
    }
    const isBaseHeld = await this.branches.isAncestor(repositoryPath, baseTip, syncTip);
    return isBaseHeld ? [syncTip] : [syncTip, baseTip];
  }

  /** Writes the base tip's tree with the spec replaced, in a throw-away index. */
  private async writeTree(
    repositoryPath: string,
    baseTip: string,
    specPath: string,
    specBlob: string,
  ): Promise<string> {
    const indexDirectory = await mkdtemp(join(tmpdir(), 'stainlex-spec-index-'));
    try {
      const environment = { GIT_INDEX_FILE: join(indexDirectory, 'index') };
      await this.commands.runSucceeding(repositoryPath, ['read-tree', baseTip], environment);
      const cacheInfo = `${regularFileMode},${specBlob},${specPath}`;
      await this.commands.runSucceeding(
        repositoryPath,
        ['update-index', '--add', '--cacheinfo', cacheInfo],
        environment,
      );
      const treeOutcome = await this.commands.runGit(repositoryPath, ['write-tree'], environment);
      this.commands.assertSucceeded(repositoryPath, ['write-tree'], treeOutcome);
      return treeOutcome.stdout.trim();
    } finally {
      await rm(indexDirectory, { recursive: true, force: true });
    }
  }
}
