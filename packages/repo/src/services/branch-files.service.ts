import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IProcessRunner } from '@stainlex/writer-kit';

import { productionRemote } from '../constants/generated-commit.constant.js';
import type { IBranchFilesOutcome } from '../interfaces/i-branch-files-outcome.js';
import type { IBranchFilesRequest } from '../interfaces/i-branch-files-request.js';
import type { ITreeEntry } from '../interfaces/i-tree-entry.js';
import { GitBranchService } from './git-branch.service.js';
import { GitCommandService } from './git-command.service.js';

/** The mode of a regular, non-executable file in a git tree. */
const regularFileMode = '100644';

/** The mode of an executable file in a git tree, which a replaced file keeps. */
const executableFileMode = '100755';

/**
 * Lands files on a head branch without touching the checkout, and only ever fast-forwards it (P5):
 * the release PR's head branch (F38, M6 task 591) and the spec-sync branch (F40, M6 task 592).
 *
 * @remarks
 * - Every tree is built in a throw-away index from a commit and blobs already in the object store,
 *   so the checkout, its index and `HEAD` are never read or written.
 * - A push names a commit and no `+`, so a remote whose branch moved since the fetch refuses it. A
 *   refusal is returned, never retried or forced.
 */
export class BranchFilesService {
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
   * Commits the source commit's tree with the files replaced onto the head branch, and pushes it.
   *
   * @param request - the clone, the source commit, the head branch, the files and the message.
   * @returns the commit pushed; `null` when the head branch already holds exactly that tree, or when
   *   the remote refused the push because the head branch moved (`isRejected`).
   * @throws GitCommandFailedException when the clone has no source commit, a file's path is not one
   *   git accepts in a tree, git cannot run, or the push fails for another reason.
   * @remarks
   * The commit's first parent is the head branch's tip when `origin` has one, so the push is a
   * fast-forward; when the head branch does not contain the source commit, it is a second parent, so
   * the head branch contains it. When neither contains the required ancestor (the release branch after a
   * squash merge, or a merge whose head branch was deleted), it is the last parent: the PR's merge
   * base is then the base branch's tip, so the files both sides rewrote (the manifest, the
   * CHANGELOG) never conflict, and the PR's diff is the source's changes plus the files (task 591
   * review, C1). The tree is still the source's, so a commit only on the base branch is undone by
   * the merge; the release branch receives only release PRs. Release-please rebuilds its branch from
   * the source and force-pushes it; stainlex stacks instead, a stainlex choice (P5) whose history shape is UNCONFIRMED against
   * Stainless.
   */
  async pushFiles(request: IBranchFilesRequest): Promise<IBranchFilesOutcome> {
    const { repositoryPath, sourceCommit: sourceTip, headBranch } = request;
    await this.commands.runSucceeding(repositoryPath, ['fetch', '--quiet', productionRemote], {});
    const headTip = await this.branches.findTip(
      repositoryPath,
      `refs/remotes/${productionRemote}/${headBranch}`,
    );
    const entries: ITreeEntry[] = [];
    for (const file of request.files) {
      entries.push({ path: file.path, blob: await this.writeBlob(repositoryPath, file.content) });
    }
    const tree = await this.writeTree(repositoryPath, sourceTip, entries);
    const parents = await this.appendUncontained(
      repositoryPath,
      await this.resolveParents(repositoryPath, sourceTip, headTip),
      request.requiredAncestor,
    );
    const isUnchanged =
      headTip !== null &&
      parents.length === 1 &&
      tree === (await this.readTree(repositoryPath, headTip));
    if (isUnchanged) {
      return { commit: null, isRejected: false };
    }
    const commit = await this.commands.readSucceeding(repositoryPath, [
      'commit-tree',
      tree,
      ...parents.flatMap((parent) => ['-p', parent]),
      '-m',
      this.commands.formatCommitMessage(request.message),
    ]);
    const isPushed = await this.pushCommit(repositoryPath, headBranch, commit);
    return isPushed ? { commit, isRejected: false } : { commit: null, isRejected: true };
  }

  /**
   * Lists the branches `origin` holds, as of the last fetch.
   *
   * @param repositoryPath - the clone's working directory.
   * @returns the branch names, without `refs/remotes/origin/`, in git's (byte) order; `HEAD` is left
   *   out.
   * @throws GitCommandFailedException when git cannot run.
   */
  async listRemoteBranches(repositoryPath: string): Promise<readonly string[]> {
    const prefix = `refs/remotes/${productionRemote}/`;
    const listing = await this.commands.readSucceeding(repositoryPath, [
      'for-each-ref',
      '--format=%(refname)',
      prefix,
    ]);
    return listing
      .split('\n')
      .filter((ref) => ref.startsWith(prefix))
      .map((ref) => ref.slice(prefix.length))
      .filter((branch) => branch !== 'HEAD');
  }

  /**
   * Writes text to the object store as a blob.
   *
   * @param repositoryPath - the clone's working directory.
   * @param text - the blob's text, passed through git's standard input, so valid UTF-8.
   * @returns the blob's object id.
   * @throws GitCommandFailedException when git cannot run.
   */
  async writeBlob(repositoryPath: string, text: string): Promise<string> {
    const blobArguments = ['hash-object', '-w', '--stdin'];
    const outcome = await this.commands.runGit(repositoryPath, blobArguments, {}, text);
    this.commands.assertSucceeded(repositoryPath, blobArguments, outcome);
    return outcome.stdout.trim();
  }

  /**
   * Writes a commit's tree with some entries added or replaced, in a throw-away index.
   *
   * @param repositoryPath - the clone's working directory.
   * @param baseCommit - the commit whose tree is the starting point.
   * @param entries - the files to place: each keeps the executable mode the base tree gives its path,
   *   and is otherwise a regular file.
   * @returns the new tree's object id.
   * @throws GitCommandFailedException when git refuses a path or cannot run.
   */
  async writeTree(
    repositoryPath: string,
    baseCommit: string,
    entries: readonly ITreeEntry[],
  ): Promise<string> {
    const indexDirectory = await mkdtemp(join(tmpdir(), 'stainlex-branch-index-'));
    try {
      const environment = { GIT_INDEX_FILE: join(indexDirectory, 'index') };
      await this.commands.runSucceeding(repositoryPath, ['read-tree', baseCommit], environment);
      const executablePaths = await this.listExecutablePaths(repositoryPath, baseCommit, entries);
      for (const entry of entries) {
        const mode = executablePaths.has(entry.path) ? executableFileMode : regularFileMode;
        const cacheInfo = `${mode},${entry.blob},${entry.path}`;
        await this.commands.runSucceeding(
          repositoryPath,
          ['update-index', '--add', '--cacheinfo', cacheInfo],
          environment,
        );
      }
      const treeOutcome = await this.commands.runGit(repositoryPath, ['write-tree'], environment);
      this.commands.assertSucceeded(repositoryPath, ['write-tree'], treeOutcome);
      return treeOutcome.stdout.trim();
    } finally {
      await rm(indexDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Pushes a commit to a branch on `origin` with no `+`, so the remote only ever fast-forwards.
   *
   * @param repositoryPath - the clone's working directory.
   * @param branch - the branch, by name.
   * @param commit - the commit the branch should point at.
   * @returns `true` when pushed; `false` when the remote refused it because the branch moved.
   * @throws GitCommandFailedException for any other failure.
   */
  async pushCommit(repositoryPath: string, branch: string, commit: string): Promise<boolean> {
    const pushArguments = ['push', '--quiet', productionRemote, `${commit}:refs/heads/${branch}`];
    const outcome = await this.commands.runGit(repositoryPath, pushArguments, {});
    const isRefused =
      outcome.spawnError === null &&
      !outcome.timedOut &&
      outcome.exitCode !== 0 &&
      outcome.stderr.includes('[rejected]');
    if (isRefused) {
      return false;
    }
    this.commands.assertSucceeded(repositoryPath, pushArguments, outcome);
    return true;
  }

  /**
   * Lists which of the entries' paths are executable files in a commit's tree.
   *
   * @param repositoryPath - the clone's working directory.
   * @param baseCommit - the commit whose tree is read.
   * @param entries - the files about to be placed.
   * @returns the paths whose base-tree mode is `100755`.
   */
  private async listExecutablePaths(
    repositoryPath: string,
    baseCommit: string,
    entries: readonly ITreeEntry[],
  ): Promise<ReadonlySet<string>> {
    if (entries.length === 0) {
      return new Set();
    }
    const listing = await this.commands.readSucceeding(repositoryPath, [
      'ls-tree',
      baseCommit,
      '--',
      ...entries.map((entry) => entry.path),
    ]);
    return new Set(
      listing
        .split('\n')
        .filter((line) => line.startsWith(`${executableFileMode} `))
        .map((line) => line.slice(line.indexOf('\t') + 1)),
    );
  }

  /** The tree a commit points at. */
  private readTree(repositoryPath: string, commit: string): Promise<string> {
    return this.commands.readSucceeding(repositoryPath, ['rev-parse', `${commit}^{tree}`]);
  }

  /**
   * The parents of a commit on a branch: its tip, plus the source tip when the branch does not
   * contain it; the source tip alone when there is no branch yet.
   *
   * @param repositoryPath - the clone's working directory.
   * @param sourceTip - the commit the branch should contain.
   * @param branchTip - the branch's tip, or `null` when there is none.
   * @returns the parents, first parent first.
   */
  async resolveParents(
    repositoryPath: string,
    sourceTip: string,
    branchTip: string | null,
  ): Promise<readonly string[]> {
    if (branchTip === null) {
      return [sourceTip];
    }
    const isSourceHeld = await this.branches.isAncestor(repositoryPath, sourceTip, branchTip);
    return isSourceHeld ? [branchTip] : [branchTip, sourceTip];
  }

  /**
   * Adds a commit as the last parent unless a parent already contains it.
   *
   * @param repositoryPath - the clone's working directory.
   * @param parents - the parents so far, first parent first.
   * @param commit - the commit the new commit must contain.
   * @returns the parents, with `commit` last when no parent held it.
   */
  private async appendUncontained(
    repositoryPath: string,
    parents: readonly string[],
    commit: string,
  ): Promise<readonly string[]> {
    for (const parent of parents) {
      if (await this.branches.isAncestor(repositoryPath, commit, parent)) {
        return parents;
      }
    }
    return [...parents, commit];
  }
}
