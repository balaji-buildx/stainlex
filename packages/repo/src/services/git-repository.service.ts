import { cp, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

import type { IChildProcessOutcome, IProcessRunner } from '@stainlex/writer-kit';

import {
  breakingChangeBaselineTag,
  releaseBranchRemote,
} from '../constants/breaking-change-baseline.constant.js';
import { pushAttemptLimit } from '../constants/git-command-limits.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { PushRejectedException } from '../exceptions/push-rejected.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import type { IGitCommitMessage } from '../interfaces/i-git-commit-message.js';
import type { IGitTrailer } from '../interfaces/i-git-trailer.js';
import { GitCommandService } from './git-command.service.js';

/** Printed by `git push` on stderr, in the pinned locale, for a ref the remote refused or turned away. */
const pushRejectionPattern = /\[(?:remote )?rejected\]/;

/**
 * Reads a git repository: resolves revisions, finds the breaking-change baseline and writes a
 * revision's tree to a directory. It writes to the repository only through `commitTree`, `fetch` and
 * `pushFastForward`, and none of them can rewrite history: a commit is added on top of a branch's
 * tip and a push is fast-forward only (F37).
 *
 * @remarks
 * Every command runs through {@link GitCommandService}, which isolates its environment, pins line
 * endings, the locale and the identity, and marks the one repository safe.
 */
export class GitRepositoryService {
  /** Runs each git command, isolated and with the fixed options. */
  private readonly commands: GitCommandService;

  /**
   * @param runner - runs each git command.
   * @param gitExecutable - the git to run: `git` from `PATH`, or an absolute path.
   */
  constructor(runner: IProcessRunner, gitExecutable: string) {
    this.commands = new GitCommandService(runner, gitExecutable);
  }

  /**
   * Resolves a revision to the commit it names.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - a tag, a branch, a commit or any other revision git accepts.
   * @returns the full commit hash; a tag is followed to the commit it points at.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run or `repositoryPath` is not a repository.
   */
  async resolveRevision(repositoryPath: string, revision: string): Promise<string> {
    const commit = await this.commands.findCommit(repositoryPath, revision);
    if (commit === null) {
      throw new RevisionNotFoundException(repositoryPath, revision);
    }
    return commit;
  }

  /**
   * Writes a revision's tree, every tracked file as committed, to a directory.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the revision whose tree is written.
   * @param targetDirectory - where the files go; created when missing. A relative path is resolved
   *   against the current directory, never against `repositoryPath` where git runs. It should be
   *   empty: git refuses to overwrite a file already there, and that fails the command.
   * @returns once every file is written.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run or a file cannot be written.
   * @remarks
   * The tree is read into a temporary index outside the repository (`GIT_INDEX_FILE`) and checked
   * out from there with a path prefix, so the repository's own index, working tree and refs are left
   * untouched. `git archive` is not used because its tarball would need a second tool to unpack.
   */
  async archiveRevision(
    repositoryPath: string,
    revision: string,
    targetDirectory: string,
  ): Promise<void> {
    const commit = await this.resolveRevision(repositoryPath, revision);
    const indexDirectory = await mkdtemp(join(tmpdir(), 'stainlex-git-index-'));
    const indexEnvironment = { GIT_INDEX_FILE: join(indexDirectory, 'index') };
    const prefix = resolve(targetDirectory).replaceAll('\\', '/').replace(/\/?$/, '/');
    try {
      await this.commands.runSucceeding(repositoryPath, ['read-tree', commit], indexEnvironment);
      await this.commands.runSucceeding(
        repositoryPath,
        ['checkout-index', '--all', `--prefix=${prefix}`],
        indexEnvironment,
      );
    } finally {
      await rm(indexDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Finds the revision a new build's breaking changes are judged against (F41).
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param releaseBranch - the target's release branch, as the caller resolved it from
   *   `publish.release.branch`, else the `#branch` of `production_repo`, else `main` (F38).
   * @returns the commit of the `breaking-change-baseline` tag, else of the local release branch,
   *   else of `origin`'s copy of it (a CI checkout often has only that), else `null` for a
   *   repository with none of them, such as a new SDK.
   * @throws GitCommandFailedException when git cannot run or `repositoryPath` is not a repository.
   * @remarks
   * Each is looked up by its full ref name, so a branch named like the tag, or a tag named like the
   * branch, can never stand in for the other.
   */
  async findBaseline(repositoryPath: string, releaseBranch: string): Promise<string | null> {
    const [taggedCommit, localCommit, remoteCommit] = await Promise.all([
      this.commands.findCommit(repositoryPath, `refs/tags/${breakingChangeBaselineTag}`),
      this.commands.findCommit(repositoryPath, `refs/heads/${releaseBranch}`),
      this.commands.findCommit(
        repositoryPath,
        `refs/remotes/${releaseBranchRemote}/${releaseBranch}`,
      ),
    ]);
    return taggedCommit ?? localCommit ?? remoteCommit;
  }

  /**
   * Fetches a remote's branches into the repository's remote-tracking refs.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @returns once the fetch has finished.
   * @throws GitCommandFailedException when git cannot run or the fetch fails.
   */
  async fetch(repositoryPath: string, remote: string): Promise<void> {
    await this.commands.runSucceeding(repositoryPath, ['fetch', remote], {});
  }

  /**
   * Commits a directory's files on top of a local branch without touching the user's checkout.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branch - the local branch that receives the commit, by name (no `refs/heads/`).
   * @param treeDirectory - the directory whose files become the branch's whole tree: tracked files
   *   it lacks are deleted, and a `.git` entry in it is skipped.
   * @param message - the commit message and its trailers.
   * @returns the new commit, or `null` when the tree equals the branch's tip and nothing was
   *   committed.
   * @throws RevisionNotFoundException when the repository has no such local branch.
   * @throws GitCommandFailedException when the branch is checked out in any working tree (moving it
   *   would desync that checkout), or when git cannot run.
   * @remarks
   * The commit is made in a scratch `git worktree`, detached at the branch's tip and removed
   * afterwards (also on failure), so the repository's own index and working tree are never read or
   * written. The user's git hooks are suppressed for it through an empty `core.hooksPath` (never
   * `--no-verify`), so the commit is the same on every machine (ON-35, P3). The branch ref then moves with `update-ref <ref> <new> <tip>`, which fails when the
   * branch moved meanwhile instead of overwriting it.
   */
  async commitTree(
    repositoryPath: string,
    branch: string,
    treeDirectory: string,
    message: IGitCommitMessage,
  ): Promise<string | null> {
    const branchRef = `refs/heads/${branch}`;
    const tip = await this.resolveRevision(repositoryPath, branchRef);
    await this.assertBranchNotCheckedOut(repositoryPath, branchRef);
    const scratchRoot = await mkdtemp(join(tmpdir(), 'stainlex-git-worktree-'));
    try {
      const scratchDirectory = join(scratchRoot, 'worktree');
      const hooksOff = await this.createHooksOffEnvironment(scratchRoot);
      const addArguments = ['worktree', 'add', '--detach', scratchDirectory, tip];
      await this.commands.runSucceeding(repositoryPath, addArguments, hooksOff);
      if (!(await this.stageTree(scratchDirectory, treeDirectory))) {
        return null;
      }
      const commit = await this.commitStaged(scratchDirectory, message, hooksOff);
      await this.commands.runSucceeding(
        repositoryPath,
        ['update-ref', branchRef, commit, tip],
        hooksOff,
      );
      return commit;
    } finally {
      await this.removeScratchWorktree(repositoryPath, scratchRoot);
    }
  }

  /**
   * Reads the trailers that end a commit's message.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the commit, branch or other revision to read.
   * @returns its trailers in message order (continuation lines unfolded), empty when it has none.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run.
   */
  async readTrailers(repositoryPath: string, revision: string): Promise<readonly IGitTrailer[]> {
    const commit = await this.resolveRevision(repositoryPath, revision);
    const printed = await this.commands.readSucceeding(repositoryPath, [
      'log',
      '-1',
      '--format=%(trailers:only,unfold)',
      commit,
    ]);
    return printed
      .split(/\r?\n/)
      .filter((line) => line.includes(':'))
      .map((line) => {
        const separator = line.indexOf(':');
        return { key: line.slice(0, separator), value: line.slice(separator + 1).trim() };
      });
  }

  /**
   * Pushes local branches to a remote, fast-forward only. Never forces.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param branches - local branch names (no `refs/heads/`). The refspec is built here as
   *   `refs/heads/<b>:refs/heads/<b>` and nothing else is passed: no `--force`,
   *   `--force-with-lease` or `+` refspec ever (F37).
   * @param redoStep - the caller's step, called with no arguments at most `pushAttemptLimit - 1` times, each time after a rejection and the fetch (for example, the
   *   integration that produced the branches). Without one, the push alone is tried again.
   * @returns once every branch is pushed; at once when `branches` is empty.
   * @throws PushRejectedException when the remote rejects all `pushAttemptLimit` attempts.
   * @throws GitCommandFailedException when git cannot run or the push fails for another reason.
   */
  async pushFastForward(
    repositoryPath: string,
    remote: string,
    branches: readonly string[],
    redoStep?: () => Promise<void>,
  ): Promise<void> {
    if (branches.length === 0) {
      return;
    }
    const refspecs = branches.map((branch) => `refs/heads/${branch}:refs/heads/${branch}`);
    const gitArguments = ['push', remote, ...refspecs];
    for (let attempt = 1; attempt <= pushAttemptLimit; attempt += 1) {
      const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
      if (!this.isPushRejected(outcome)) {
        this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
        return;
      }
      if (attempt < pushAttemptLimit) {
        await this.fetch(repositoryPath, remote);
        await redoStep?.();
      }
    }
    throw new PushRejectedException(repositoryPath, remote, branches, pushAttemptLimit);
  }

  /**
   * Fails when a branch is checked out in the repository's main or any linked working tree.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branchRef - the full ref, `refs/heads/<branch>`.
   * @throws GitCommandFailedException when it is checked out: moving it would desync that checkout.
   */
  private async assertBranchNotCheckedOut(
    repositoryPath: string,
    branchRef: string,
  ): Promise<void> {
    const worktrees = await this.commands.readSucceeding(repositoryPath, [
      'worktree',
      'list',
      '--porcelain',
    ]);
    if (worktrees.split(/\r?\n/).includes(`branch ${branchRef}`)) {
      throw new GitCommandFailedException(
        repositoryPath,
        ['update-ref', branchRef],
        `${branchRef} is checked out in a working tree, and moving it would desync that checkout`,
      );
    }
  }

  /**
   * Makes a scratch worktree hold exactly the files of a directory.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param treeDirectory - the directory whose files replace the worktree's.
   * @returns once the files are copied; a `.git` entry in either is left alone.
   */
  private async replaceWorktreeFiles(
    worktreeDirectory: string,
    treeDirectory: string,
  ): Promise<void> {
    for (const entry of await readdir(worktreeDirectory)) {
      if (entry !== '.git') {
        await rm(join(worktreeDirectory, entry), { recursive: true, force: true });
      }
    }
    await cp(treeDirectory, worktreeDirectory, {
      recursive: true,
      filter: (source) => basename(source) !== '.git',
    });
  }

  /**
   * Makes a scratch worktree hold exactly the files of a directory, staged.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param treeDirectory - the directory whose files replace the worktree's.
   * @returns whether anything differs from the worktree's checked-out commit.
   */
  private async stageTree(worktreeDirectory: string, treeDirectory: string): Promise<boolean> {
    await this.replaceWorktreeFiles(worktreeDirectory, treeDirectory);
    await this.commands.runSucceeding(worktreeDirectory, ['add', '--all'], {});
    const stagedFiles = await this.commands.readSucceeding(worktreeDirectory, [
      'diff',
      '--cached',
      '--name-only',
    ]);
    return stagedFiles !== '';
  }

  /**
   * Commits what is staged in a scratch worktree.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param message - the message, whose trailers follow its text after a blank line.
   * @param environment - variables the commit needs, such as the empty hooks path.
   * @returns the new commit.
   */
  private async commitStaged(
    worktreeDirectory: string,
    message: IGitCommitMessage,
    environment: Readonly<Record<string, string>>,
  ): Promise<string> {
    const trailerLines = message.trailers.map((trailer) => `${trailer.key}: ${trailer.value}`);
    const fullMessage = [message.text, ...(trailerLines.length === 0 ? [] : ['', ...trailerLines])];
    await this.commands.runSucceeding(
      worktreeDirectory,
      ['commit', '--quiet', '-m', fullMessage.join('\n')],
      environment,
    );
    return this.resolveRevision(worktreeDirectory, 'HEAD');
  }

  /**
   * Creates an empty hooks directory and the environment that makes git use it as `core.hooksPath`.
   *
   * @param scratchRoot - the scratch directory that will hold the hooks directory.
   * @returns the variables to run a command with, so none of the user's hooks run (ON-35).
   */
  private async createHooksOffEnvironment(
    scratchRoot: string,
  ): Promise<Readonly<Record<string, string>>> {
    const hooksDirectory = join(scratchRoot, 'no-hooks');
    await mkdir(hooksDirectory);
    return {
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.hooksPath',
      GIT_CONFIG_VALUE_0: hooksDirectory,
    };
  }

  /**
   * Removes a scratch worktree and its directory, whether or not the commit succeeded.
   *
   * @param repositoryPath - the repository that owns the worktree.
   * @param scratchRoot - the scratch directory holding the `worktree` directory.
   * @returns once the directory and the repository's record of the worktree are gone.
   */
  private async removeScratchWorktree(repositoryPath: string, scratchRoot: string): Promise<void> {
    const removeArguments = ['worktree', 'remove', '--force', join(scratchRoot, 'worktree')];
    await this.commands.runGit(repositoryPath, removeArguments, {});
    await rm(scratchRoot, { recursive: true, force: true });
    await this.commands.runGit(repositoryPath, ['worktree', 'prune'], {});
  }

  /**
   * Tells a push the remote refused from one that failed for another reason.
   *
   * @param outcome - how `git push` ended.
   * @returns whether it ran, failed, and named a rejected ref.
   */
  private isPushRejected(outcome: IChildProcessOutcome): boolean {
    return (
      outcome.spawnError === null &&
      !outcome.timedOut &&
      outcome.exitCode !== 0 &&
      pushRejectionPattern.test(outcome.stderr)
    );
  }
}
