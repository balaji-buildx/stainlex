import type { IProcessRunner } from '@stainlex/writer-kit';

import type { IBranchUpdate } from '../interfaces/i-branch-update.js';
import type { IGitCommitMessage } from '../interfaces/i-git-commit-message.js';
import { GitCommandService } from './git-command.service.js';
import { ScratchWorktreeService } from './scratch-worktree.service.js';

/** Printed by `git push --delete`, in the pinned locale, for a branch the remote no longer has. */
const remoteRefMissingText = 'remote ref does not exist';

/**
 * The branch operations a conflict review needs beyond `GitRepositoryService` (F37, M6 design
 * §3.2.3.3–4): ancestry, the `-s ours` merge commit, compare-and-swap branch updates, and deleting a
 * remote branch.
 *
 * @remarks
 * Nothing here forces. A local branch is created, moved or deleted only from the tip the caller
 * expects, in one ref transaction with the user's hooks suppressed (ON-35). A remote branch is
 * deleted with `push --delete`, never overwritten: the review branches are deleted and recreated,
 * never force-pushed. The user's checkout, index and `HEAD` are never read or written.
 */
export class GitBranchService {
  /** Runs each git command, isolated and with the fixed options. */
  private readonly commands: GitCommandService;

  /** Makes the ref transactions. */
  private readonly scratchWorktrees: ScratchWorktreeService;

  /**
   * @param runner - runs each git command.
   * @param gitExecutable - the git to run: `git` from `PATH`, or an absolute path.
   */
  constructor(runner: IProcessRunner, gitExecutable: string) {
    this.commands = new GitCommandService(runner, gitExecutable);
    this.scratchWorktrees = new ScratchWorktreeService(this.commands);
  }

  /**
   * Looks a ref up as a commit.
   *
   * @param repositoryPath - the repository's working directory.
   * @param ref - the full ref, such as `refs/heads/next` or `refs/remotes/origin/next`.
   * @returns the commit it points at, or `null` when there is no such ref.
   * @throws GitCommandFailedException when git cannot run.
   */
  findTip(repositoryPath: string, ref: string): Promise<string | null> {
    return this.commands.findCommit(repositoryPath, ref);
  }

  /**
   * Tells whether one commit is an ancestor of another, or the same commit.
   *
   * @param repositoryPath - the repository's working directory.
   * @param ancestor - the commit that may be contained.
   * @param descendant - the commit that may contain it.
   * @returns whether `descendant`'s history holds `ancestor`.
   * @throws GitCommandFailedException when git fails for a reason other than "not an ancestor".
   */
  async isAncestor(repositoryPath: string, ancestor: string, descendant: string): Promise<boolean> {
    const gitArguments = ['merge-base', '--is-ancestor', ancestor, descendant];
    const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
    if (outcome.spawnError === null && !outcome.timedOut && outcome.exitCode === 1) {
      return false;
    }
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    return true;
  }

  /**
   * Makes a merge commit that keeps its first parent's tree: what `git merge -s ours` records,
   * made with `commit-tree` so the first parent is fixed by construction and a second parent that
   * is already an ancestor still gives a merge.
   *
   * @param repositoryPath - the repository's working directory.
   * @param firstParent - the commit whose tree the merge keeps.
   * @param secondParent - the commit merged in.
   * @param message - the commit message and its trailers.
   * @returns the new commit; no branch moves.
   * @throws GitCommandFailedException when git cannot run or a parent is not a commit.
   * @remarks `commit-tree` runs no hooks, so the commit is the same on every machine (ON-35, P3).
   */
  commitMerge(
    repositoryPath: string,
    firstParent: string,
    secondParent: string,
    message: IGitCommitMessage,
  ): Promise<string> {
    return this.commands.readSucceeding(repositoryPath, [
      'commit-tree',
      `${firstParent}^{tree}`,
      '-p',
      firstParent,
      '-p',
      secondParent,
      '-m',
      this.commands.formatCommitMessage(message),
    ]);
  }

  /**
   * Creates, moves and deletes local branches in one compare-and-swap transaction (see
   * {@link ScratchWorktreeService.updateBranches}).
   *
   * @param repositoryPath - the repository's working directory.
   * @param updates - each branch, the tip it must be at, and its new tip.
   * @returns once every update is made.
   * @throws GitCommandFailedException when a branch is checked out, exists or has moved: nothing
   *   changes.
   */
  updateBranches(repositoryPath: string, updates: readonly IBranchUpdate[]): Promise<void> {
    return this.scratchWorktrees.updateBranches(repositoryPath, updates);
  }

  /**
   * Finds the newest commit on a revision's first-parent chain whose message has a trailer.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - where the walk starts.
   * @param trailerKey - the trailer's key; it must hold no regular-expression character but `-`.
   * @returns the commit's full hash, or `null` when no first-parent commit has a line starting
   *   `<key>: `.
   * @throws GitCommandFailedException when git cannot run or the revision is missing.
   */
  async findNewestTrailerCommit(
    repositoryPath: string,
    revision: string,
    trailerKey: string,
  ): Promise<string | null> {
    const commit = await this.commands.readSucceeding(repositoryPath, [
      'log',
      '--first-parent',
      '--max-count=1',
      `--grep=^${trailerKey}: `,
      '--format=%H',
      revision,
    ]);
    return commit === '' ? null : commit;
  }

  /**
   * Deletes branches on a remote with `push --delete`, one at a time; a branch the remote no longer
   * has (a forge that deletes a merged review's branches) counts as deleted. Never forces.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param branches - the branch names (no `refs/heads/`).
   * @returns once none of them is on the remote, nor left as a remote-tracking ref.
   * @throws GitCommandFailedException when git cannot run or the remote refuses a deletion.
   */
  async deleteRemoteBranches(
    repositoryPath: string,
    remote: string,
    branches: readonly string[],
  ): Promise<void> {
    for (const branch of branches) {
      const gitArguments = ['push', remote, '--delete', `refs/heads/${branch}`];
      const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
      if (!outcome.stderr.includes(remoteRefMissingText)) {
        this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
        continue;
      }
      // The remote had already deleted it, so git kept the stale remote-tracking ref: drop it.
      await this.commands.runSucceeding(
        repositoryPath,
        ['branch', '--delete', '--remotes', `${remote}/${branch}`],
        {},
      );
    }
  }
}
