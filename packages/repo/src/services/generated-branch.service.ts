import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import type { IProcessRunner } from '@stainlex/writer-kit';

import type { IGitCommitMessage } from '../interfaces/i-git-commit-message.js';
import { GitCommandService } from './git-command.service.js';
import { ScratchWorktreeService } from './scratch-worktree.service.js';

/**
 * Brings a branch into being and answers whether it can be moved: what `build --integrate` needs
 * before it can commit onto `generated` (F37, ON-39).
 *
 * @remarks
 * Nothing here moves an existing branch or deletes one, and nothing forces: a branch is made from
 * the remote's copy with `git branch` (which refuses to replace one), and a root commit is
 * recorded with `update-ref <ref> <new> ""`, which fails when the ref exists. The user's checkout,
 * index and `HEAD` are never read or written.
 */
export class GeneratedBranchService {
  /** Runs each git command, isolated and with the fixed options. */
  private readonly commands: GitCommandService;

  /** Tells whether a working tree has a branch checked out. */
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
   * Makes sure a local branch exists when the remote has one: an existing local branch is left
   * exactly as it is, and a missing one is created at the remote-tracking branch's commit.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branch - the branch's name (no `refs/heads/`).
   * @param remote - the remote whose remote-tracking branch is the source.
   * @returns `true` when the local branch exists afterwards, `false` when neither it nor the
   *   remote-tracking branch exists (the caller then starts the branch with a root commit).
   * @throws GitCommandFailedException when git cannot run, or the branch appears meanwhile.
   */
  async ensureLocalBranch(
    repositoryPath: string,
    branch: string,
    remote: string,
  ): Promise<boolean> {
    if ((await this.commands.findCommit(repositoryPath, `refs/heads/${branch}`)) !== null) {
      return true;
    }
    const remoteRef = `refs/remotes/${remote}/${branch}`;
    if ((await this.commands.findCommit(repositoryPath, remoteRef)) === null) {
      return false;
    }
    await this.commands.runSucceeding(
      repositoryPath,
      ['branch', '--no-track', branch, remoteRef],
      {},
    );
    return true;
  }

  /**
   * Tells whether a local branch is checked out in the repository's main or a linked working tree.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branch - the branch's name (no `refs/heads/`).
   * @returns whether committing onto it would desync that checkout.
   * @throws GitCommandFailedException when git cannot run.
   */
  isBranchCheckedOut(repositoryPath: string, branch: string): Promise<boolean> {
    return this.scratchWorktrees.isBranchCheckedOut(repositoryPath, `refs/heads/${branch}`);
  }

  /**
   * Starts a branch that does not exist with one parentless commit holding a directory's files.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branch - the new branch's name (no `refs/heads/`).
   * @param treeDirectory - the directory whose files become the commit's whole tree.
   * @param message - the commit message and its trailers.
   * @returns the new root commit.
   * @throws GitCommandFailedException when the branch exists (it is never replaced), or git cannot
   *   run.
   * @remarks
   * The tree is staged in a temporary index outside the repository (`GIT_INDEX_FILE`) from the
   * directory as a work tree, so the repository's own index and checkout are untouched, and the
   * commit runs no hooks (`commit-tree` has none), so it is the same on every machine (ON-35, P3).
   */
  async commitRootTree(
    repositoryPath: string,
    branch: string,
    treeDirectory: string,
    message: IGitCommitMessage,
  ): Promise<string> {
    const scratchRoot = await mkdtemp(join(tmpdir(), 'stainlex-git-root-'));
    const indexEnvironment = { GIT_INDEX_FILE: join(scratchRoot, 'index') };
    const workTree = `--work-tree=${resolve(treeDirectory).replaceAll('\\', '/')}`;
    try {
      await this.commands.runSucceeding(
        repositoryPath,
        [workTree, 'add', '--all'],
        indexEnvironment,
      );
      const treeArguments = ['write-tree'];
      const treeOutcome = await this.commands.runGit(
        repositoryPath,
        treeArguments,
        indexEnvironment,
      );
      this.commands.assertSucceeded(repositoryPath, treeArguments, treeOutcome);
      const commit = await this.commands.readSucceeding(repositoryPath, [
        'commit-tree',
        treeOutcome.stdout.trim(),
        '-m',
        this.commands.formatCommitMessage(message),
      ]);
      await this.commands.runSucceeding(
        repositoryPath,
        ['update-ref', `refs/heads/${branch}`, commit, ''],
        {},
      );
      return commit;
    } finally {
      await rm(scratchRoot, { recursive: true, force: true });
    }
  }
}
