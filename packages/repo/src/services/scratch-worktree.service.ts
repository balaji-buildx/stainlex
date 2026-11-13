import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import type { IBranchReset } from '../interfaces/i-branch-reset.js';
import type { IBranchUpdate } from '../interfaces/i-branch-update.js';
import type { IScratchWorktree } from '../interfaces/i-scratch-worktree.js';
import type { GitCommandService } from './git-command.service.js';

/**
 * Makes the scratch `git worktree` that `GitRepositoryService` writes a branch in, so the user's
 * own checkout, index and hooks are never involved, and moves the branch afterwards without ever
 * overwriting a tip that moved meanwhile.
 */
export class ScratchWorktreeService {
  /**
   * @param commands - runs each git command.
   */
  constructor(private readonly commands: GitCommandService) {}

  /**
   * Runs a write in a scratch worktree detached at a local branch's tip, then removes the worktree,
   * also when the write fails.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branch - the local branch, by name (no `refs/heads/`).
   * @param write - the write, given the worktree.
   * @returns what the write returns.
   * @throws RevisionNotFoundException when the repository has no such local branch.
   * @throws GitCommandFailedException when the branch is checked out in any working tree.
   */
  async run<T>(
    repositoryPath: string,
    branch: string,
    write: (scratch: IScratchWorktree) => Promise<T>,
  ): Promise<T> {
    const branchRef = `refs/heads/${branch}`;
    const tip = await this.commands.findCommit(repositoryPath, branchRef);
    if (tip === null) {
      throw new RevisionNotFoundException(repositoryPath, branchRef);
    }
    await this.assertBranchNotCheckedOut(repositoryPath, branchRef);
    const scratchRoot = await mkdtemp(join(tmpdir(), 'stainlex-git-worktree-'));
    try {
      const directory = join(scratchRoot, 'worktree');
      const hooksOff = await this.createHooksOffEnvironment(scratchRoot);
      const addArguments = ['worktree', 'add', '--detach', directory, tip];
      await this.commands.runSucceeding(repositoryPath, addArguments, hooksOff);
      return await write({ directory, branchRef, tip, hooksOff });
    } finally {
      await this.removeScratchWorktree(repositoryPath, scratchRoot);
    }
  }

  /**
   * Moves a branch from the scratch worktree's tip to a new commit with
   * `update-ref <ref> <new> <tip>`, which fails when the branch moved meanwhile instead of
   * overwriting it.
   *
   * @param repositoryPath - the repository's working directory.
   * @param scratch - the worktree the commit was made in.
   * @param commit - the branch's new tip.
   * @returns once the branch points at `commit`.
   */
  async moveBranch(
    repositoryPath: string,
    scratch: IScratchWorktree,
    commit: string,
  ): Promise<void> {
    await this.commands.runSucceeding(
      repositoryPath,
      ['update-ref', scratch.branchRef, commit, scratch.tip],
      scratch.hooksOff,
    );
  }

  /**
   * Sets local branches back to earlier commits in one `update-ref --stdin` transaction, each only
   * if it is still at its expected tip, so either every branch is reset or none is. It runs with
   * the user's hooks suppressed (ON-35).
   *
   * @param repositoryPath - the repository's working directory.
   * @param resets - each branch, the tip it must be at, and the commit it is set to.
   * @returns once every branch points at its target.
   * @throws GitCommandFailedException when a branch is checked out, or has moved: none is reset.
   */
  resetBranches(repositoryPath: string, resets: readonly IBranchReset[]): Promise<void> {
    return this.updateBranches(repositoryPath, resets);
  }

  /**
   * Creates, moves and deletes local branches in one `update-ref --stdin` transaction, each
   * compare-and-swapped from its expected tip (a create only when the branch does not exist), so
   * either every update happens or none does. Nothing is forced, and the user's hooks are
   * suppressed (ON-35).
   *
   * @param repositoryPath - the repository's working directory.
   * @param updates - each branch, the tip it must be at (`null`: must not exist), and its new tip
   *   (`null`: deleted).
   * @returns once every update is made.
   * @throws GitCommandFailedException when a branch is checked out, exists or has moved: nothing
   *   changes.
   */
  async updateBranches(repositoryPath: string, updates: readonly IBranchUpdate[]): Promise<void> {
    const refs = updates.map(({ branch }) => this.toRef(branch));
    for (const ref of refs.filter((candidate) => candidate.startsWith('refs/heads/'))) {
      await this.assertBranchNotCheckedOut(repositoryPath, ref);
    }
    const scratchRoot = await mkdtemp(join(tmpdir(), 'stainlex-git-reset-'));
    try {
      const hooksOff = await this.createHooksOffEnvironment(scratchRoot);
      const lines = updates.map((update) => this.toTransactionLine(update));
      const input = ['start\n', ...lines, 'prepare\n', 'commit\n'].join('');
      const gitArguments = ['update-ref', '--stdin'];
      const outcome = await this.commands.runGit(repositoryPath, gitArguments, hooksOff, input);
      this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    } finally {
      await rm(scratchRoot, { recursive: true, force: true });
    }
  }

  /**
   * Tells whether a branch is checked out in the repository's main or any linked working tree.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branchRef - the full ref, `refs/heads/<branch>`.
   * @returns whether a working tree has it checked out.
   * @throws GitCommandFailedException when git cannot run.
   */
  async isBranchCheckedOut(repositoryPath: string, branchRef: string): Promise<boolean> {
    const worktrees = await this.commands.readSucceeding(repositoryPath, [
      'worktree',
      'list',
      '--porcelain',
    ]);
    return worktrees.split(/\r?\n/).includes(`branch ${branchRef}`);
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
    if (await this.isBranchCheckedOut(repositoryPath, branchRef)) {
      throw new GitCommandFailedException(
        repositoryPath,
        ['update-ref', branchRef],
        `${branchRef} is checked out in a working tree, and moving it would desync that checkout`,
      );
    }
  }

  /**
   * Names the ref an update is for.
   *
   * @param branch - a branch name, or a full ref starting `refs/`.
   * @returns the full ref.
   */
  private toRef(branch: string): string {
    return branch.startsWith('refs/') ? branch : `refs/heads/${branch}`;
  }

  /**
   * Writes one branch update as an `update-ref --stdin` command.
   *
   * @param update - the branch, its expected tip and its target.
   * @returns `create`, `delete` or `update`, each with the values that make it compare-and-swap.
   */
  private toTransactionLine({ branch, expectedTip, target }: IBranchUpdate): string {
    const ref = this.toRef(branch);
    if (target === null) {
      if (expectedTip === null) {
        throw new Error(
          `Deleting ${ref} needs the tip it is expected at: a delete is never blind.`,
        );
      }
      return `delete ${ref} ${expectedTip}\n`;
    }
    return expectedTip === null
      ? `create ${ref} ${target}\n`
      : `update ${ref} ${target} ${expectedTip}\n`;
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
}
