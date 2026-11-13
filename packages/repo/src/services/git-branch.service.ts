import type { IProcessRunner } from '@stainlex/writer-kit';

import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RemoteBranchRewoundException } from '../exceptions/remote-branch-rewound.exception.js';
import type { IBranchTip } from '../interfaces/i-branch-tip.js';
import type { IBranchUpdate } from '../interfaces/i-branch-update.js';
import type { IGitCommitMessage } from '../interfaces/i-git-commit-message.js';
import { GitCommandService } from './git-command.service.js';
import { ScratchWorktreeService } from './scratch-worktree.service.js';

/**
 * The branch operations a conflict review needs beyond `GitRepositoryService` (F37, M6 design
 * §3.2.3.3–4): branch tips and ancestry, the `-s ours` merge commit a review branch starts at,
 * compare-and-swap branch updates, and deleting a remote branch.
 *
 * @remarks
 * Nothing here forces. A local branch is created, moved or deleted only from the tip the caller
 * expects, in one ref transaction with the user's hooks suppressed (ON-35). A remote branch is
 * deleted only with a lease on the tip that was read (`--force-with-lease=<ref>:<tip> --delete`, a
 * compare-and-swap, never a blind force), never overwritten: the review branches are deleted and
 * recreated, never force-pushed. The user's checkout, index and `HEAD` are never read or written.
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
   * Brings remote-tracking refs up to the remote's own tips for a few branches, without a full
   * fetch: a branch the remote no longer has loses its stale tracking ref, and one it has moved is
   * fetched into its tracking ref, fast-forward only (a remote that rewound it fails the fetch).
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param branches - the branch names whose tracking refs exist.
   * @returns once each tracking ref matches the remote, or is gone with it.
   * @throws RemoteBranchRewoundException when the remote rewound a branch (a force-push).
   * @throws GitCommandFailedException when git cannot run or the fetch fails otherwise.
   */
  async syncRemoteTrackingBranches(
    repositoryPath: string,
    remote: string,
    branches: readonly IBranchTip[],
  ): Promise<void> {
    for (const { branch, tip } of branches) {
      const remoteTip = await this.readRemoteTip(repositoryPath, remote, branch);
      if (remoteTip === null) {
        await this.dropRemoteTrackingBranch(repositoryPath, remote, branch);
      } else if (remoteTip !== tip) {
        await this.fetchFastForward(repositoryPath, remote, branch);
      }
    }
  }

  /**
   * Deletes branches on a remote, each only if the remote still has it at the tip that was read:
   * `push --force-with-lease=<ref>:<tip> --delete`, a compare-and-swap delete that never overwrites
   * and never deletes a newer tip. One the remote no longer has (a forge that deletes a merged
   * review's branches) counts as deleted, and its stale remote-tracking ref is dropped.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param branches - each branch, by name, with the tip it was read at.
   * @returns once each is deleted or found already gone.
   * @throws GitCommandFailedException when git cannot run, the remote refuses, or the branch moved
   *   since it was read: it is never skipped silently, and the lease refuses a move in a race.
   */
  async deleteRemoteBranches(
    repositoryPath: string,
    remote: string,
    branches: readonly IBranchTip[],
  ): Promise<void> {
    for (const { branch, tip } of branches) {
      const ref = `refs/heads/${branch}`;
      const remoteTip = await this.readRemoteTip(repositoryPath, remote, branch);
      if (remoteTip === null) {
        await this.dropRemoteTrackingBranch(repositoryPath, remote, branch);
        continue;
      }
      const gitArguments = ['push', `--force-with-lease=${ref}:${tip}`, remote, '--delete', ref];
      if (remoteTip !== tip) {
        throw new GitCommandFailedException(
          repositoryPath,
          gitArguments,
          `'${branch}' on ${remote} moved to ${remoteTip} after this run read ${tip}; fetch and run again`,
        );
      }
      await this.commands.runSucceeding(repositoryPath, gitArguments, {});
    }
  }

  /**
   * Fetches one branch into its remote-tracking ref with a refspec that has no `+`, so the ref only
   * ever fast-forwards.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param branch - the branch's name.
   * @throws RemoteBranchRewoundException when git rejects the update as a non-fast-forward: the
   *   remote's branch no longer contains the commit the tracking ref holds (ON-45).
   * @throws GitCommandFailedException when the fetch fails for any other reason.
   */
  private async fetchFastForward(
    repositoryPath: string,
    remote: string,
    branch: string,
  ): Promise<void> {
    const refspec = `refs/heads/${branch}:refs/remotes/${remote}/${branch}`;
    const gitArguments = ['fetch', remote, refspec];
    const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
    if (outcome.exitCode !== 0 && outcome.stderr.includes('(non-fast-forward)')) {
      throw new RemoteBranchRewoundException(repositoryPath, remote, branch);
    }
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
  }

  /**
   * Reads where a remote has a branch now, with `ls-remote`.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param branch - the branch's name.
   * @returns its tip, or `null` when the remote has no such branch.
   */
  private async readRemoteTip(
    repositoryPath: string,
    remote: string,
    branch: string,
  ): Promise<string | null> {
    const listed = await this.commands.readSucceeding(repositoryPath, [
      'ls-remote',
      remote,
      `refs/heads/${branch}`,
    ]);
    const [remoteTip = ''] = listed.split(/\s/);
    return remoteTip === '' ? null : remoteTip;
  }

  /**
   * Drops the remote-tracking ref of a branch the remote no longer has.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param branch - the branch's name.
   */
  private async dropRemoteTrackingBranch(
    repositoryPath: string,
    remote: string,
    branch: string,
  ): Promise<void> {
    await this.commands.runSucceeding(
      repositoryPath,
      ['branch', '--delete', '--remotes', `${remote}/${branch}`],
      {},
    );
  }
}
