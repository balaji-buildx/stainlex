import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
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
import type { IBranchReset } from '../interfaces/i-branch-reset.js';
import type { ICherryPickOutcome } from '../interfaces/i-cherry-pick-outcome.js';
import type { IHunkFingerprint } from '../interfaces/i-hunk-fingerprint.js';
import type { IGitCommitMessage } from '../interfaces/i-git-commit-message.js';
import type { IGitTrailer } from '../interfaces/i-git-trailer.js';
import { GitCommandService } from './git-command.service.js';
import { GitPatchService } from './git-patch.service.js';
import { ScratchWorktreeService } from './scratch-worktree.service.js';

/** Printed by `git push` on stderr, in the pinned locale, for a ref the remote refused or turned away. */
const pushRejectionPattern = /\[(?:remote )?rejected\]/;

/**
 * Reads a git repository: resolves revisions, finds the breaking-change baseline, writes a
 * revision's tree to a directory, and reads trailers and first-parent history
 * (`findNewestTrailerValue`, `listCommitsAfter`, `readCommitMessage`). It writes to the repository only through
 * `commitTree`, `cherryPick`, `fetch` and `pushFastForward`, and none of them can rewrite history: a
 * commit is added on top of a branch's tip and a push is fast-forward only (F37).
 *
 * @remarks
 * Every command runs through {@link GitCommandService}, which isolates its environment, pins line
 * endings, the locale and the identity, and marks the one repository safe.
 */
export class GitRepositoryService {
  /** Runs each git command, isolated and with the fixed options. */
  private readonly commands: GitCommandService;

  /** Fingerprints the hunks of a diff. */
  private readonly patches: GitPatchService;

  /** Makes the scratch worktree each branch write happens in. */
  private readonly scratchWorktrees: ScratchWorktreeService;

  /**
   * @param runner - runs each git command.
   * @param gitExecutable - the git to run: `git` from `PATH`, or an absolute path.
   */
  constructor(runner: IProcessRunner, gitExecutable: string) {
    this.commands = new GitCommandService(runner, gitExecutable);
    this.scratchWorktrees = new ScratchWorktreeService(this.commands);
    this.patches = new GitPatchService(this.commands);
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
   * Finds the top-level directory of the repository a directory is in, so a caller that works in a
   * subdirectory can find the same place in a revision's archived tree.
   *
   * @param directory - any directory inside the repository's working tree.
   * @returns the working tree's root directory, as an absolute path.
   * @throws GitCommandFailedException when git cannot run or `directory` is not in a working tree.
   */
  async resolveTopLevel(directory: string): Promise<string> {
    return resolve(await this.commands.readSucceeding(directory, ['rev-parse', '--show-toplevel']));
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
   * Reads a remote's configured URL.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @returns the URL as configured (no `insteadOf` rewriting), or `null` when there is no such remote.
   * @throws GitCommandFailedException when git cannot run or `repositoryPath` is not a repository.
   */
  async readRemoteUrl(repositoryPath: string, remote: string): Promise<string | null> {
    const gitArguments = ['config', '--get', `remote.${remote}.url`];
    const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
    if (outcome.spawnError === null && outcome.exitCode === 1) {
      return null;
    }
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    return outcome.stdout.trim();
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
    return this.scratchWorktrees.run(repositoryPath, branch, async (scratch) => {
      if (!(await this.stageTree(scratch.directory, treeDirectory))) {
        return null;
      }
      const commit = await this.commitStaged(scratch.directory, message, scratch.hooksOff);
      await this.scratchWorktrees.moveBranch(repositoryPath, scratch, commit);
      return commit;
    });
  }

  /**
   * Cherry-picks a commit onto a local branch without touching the user's checkout, adding a
   * trailer to the picked commit's message.
   *
   * @param repositoryPath - the repository's working directory.
   * @param branch - the local branch that receives the commit, by name (no `refs/heads/`).
   * @param commit - the commit to pick, as a full hash.
   * @param trailer - appended to the picked message's trailer block.
   * @returns the new commit and no paths; or, when git's 3-way merge leaves files unmerged, a `null`
   *   commit and those paths, with the branch not moved.
   * @throws RevisionNotFoundException when the repository has no such local branch.
   * @throws GitCommandFailedException when the branch is checked out in any working tree, the pick
   *   fails for a reason other than a conflict (a merge commit, an unknown commit), or git cannot run.
   * @remarks
   * Made in a scratch worktree with the user's hooks suppressed, as `commitTree` is. The pick runs
   * with `rerere.enabled=true` (M6 design §3.2.3), so a resolution recorded earlier can replay and a
   * new conflict is recorded. The commit reuses the picked commit's message and author (`-C`), so the
   * generated commit's trailers carry over. A pick that changes nothing still commits, empty, so the
   * trailer records that the generated commit was integrated (a stainlex choice). Only
   * `rerere.enabled` is set, not `rerere.autoUpdate`, so a resolution rerere replays stays unmerged
   * and is still reported as a conflict until task 565 retrains rerere.
   */
  async cherryPick(
    repositoryPath: string,
    branch: string,
    commit: string,
    trailer: IGitTrailer,
  ): Promise<ICherryPickOutcome> {
    return this.scratchWorktrees.run(repositoryPath, branch, async (scratch) => {
      const pickArguments = ['-c', 'rerere.enabled=true', 'cherry-pick', '--no-commit', commit];
      const outcome = await this.commands.runGit(
        scratch.directory,
        pickArguments,
        scratch.hooksOff,
      );
      const conflictingPaths = await this.listUnmergedPaths(scratch.directory);
      if (conflictingPaths.length > 0) {
        return { commit: null, conflictingPaths };
      }
      this.commands.assertSucceeded(scratch.directory, pickArguments, outcome);
      const trailerArgument = `${trailer.key}: ${trailer.value}`;
      const commitArguments = ['commit', '--quiet', '--allow-empty', '-C', commit];
      await this.commands.runSucceeding(
        scratch.directory,
        [...commitArguments, '--trailer', trailerArgument],
        scratch.hooksOff,
      );
      const picked = await this.resolveRevision(scratch.directory, 'HEAD');
      await this.scratchWorktrees.moveBranch(repositoryPath, scratch, picked);
      return { commit: picked, conflictingPaths: [] };
    });
  }

  /**
   * Finds the newest value of a trailer on a revision's first-parent chain.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - where the walk starts.
   * @param trailerKey - the trailer's key; it must hold no regular-expression character but `-`.
   * @returns the trailer's value on the newest first-parent commit whose message has a line starting
   *   `<key>: `, or `null` when none has. Commits reached only through a merge's second parent are
   *   never read.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run.
   */
  async findNewestTrailerValue(
    repositoryPath: string,
    revision: string,
    trailerKey: string,
  ): Promise<string | null> {
    const tip = await this.resolveRevision(repositoryPath, revision);
    const printed = await this.commands.readSucceeding(repositoryPath, [
      'log',
      '--first-parent',
      '--max-count=1',
      `--grep=^${trailerKey}: `,
      `--format=%(trailers:key=${trailerKey},valueonly)`,
      tip,
    ]);
    const [value = ''] = printed.split(/\r?\n/);
    return value === '' ? null : value;
  }

  /**
   * Finds the best common ancestor of two revisions.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - one revision.
   * @param otherRevision - the other revision.
   * @returns the merge base's full hash, or `null` when the two share no history.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git fails for any other reason.
   */
  async findMergeBase(
    repositoryPath: string,
    revision: string,
    otherRevision: string,
  ): Promise<string | null> {
    const commits = await Promise.all([
      this.resolveRevision(repositoryPath, revision),
      this.resolveRevision(repositoryPath, otherRevision),
    ]);
    const gitArguments = ['merge-base', ...commits];
    const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
    const isUnrelated =
      outcome.exitCode === 1 && `${outcome.stdout}${outcome.stderr}`.trim() === '';
    if (isUnrelated && outcome.spawnError === null && !outcome.timedOut) {
      return null;
    }
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    return outcome.stdout.trim();
  }

  /**
   * Lists the commits on a revision's first-parent chain that come after a base, oldest first.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the newest end of the chain.
   * @param base - the commit the list starts after; it and its ancestors are left out.
   * @returns the full hashes, oldest first; empty when `revision` is `base` or behind it.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run, or when the list is longer than the kept
   *   output: a cut list would drop its oldest commits, the ones that apply first.
   */
  async listCommitsAfter(
    repositoryPath: string,
    revision: string,
    base: string,
  ): Promise<readonly string[]> {
    const [tip, baseCommit] = await Promise.all([
      this.resolveRevision(repositoryPath, revision),
      this.resolveRevision(repositoryPath, base),
    ]);
    const gitArguments = ['rev-list', '--reverse', '--first-parent', tip, `^${baseCommit}`];
    const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    if (outcome.isOutputCut) {
      throw new GitCommandFailedException(
        repositoryPath,
        gitArguments,
        'it listed too many commits',
      );
    }
    return outcome.stdout.split(/\r?\n/).filter((line) => line !== '');
  }

  /**
   * Reads a commit's whole message: its subject, body and footers.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the commit, branch or other revision to read.
   * @returns the message as written, without the newline git ends it with.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run.
   */
  async readCommitMessage(repositoryPath: string, revision: string): Promise<string> {
    const commit = await this.resolveRevision(repositoryPath, revision);
    return this.commands.readSucceeding(repositoryPath, ['log', '-1', '--format=%B', commit]);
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
   * Fingerprints every hunk of the diff between two commits (see {@link GitPatchService}).
   *
   * @param repositoryPath - the repository's working directory.
   * @param from - the older commit.
   * @param to - the newer commit.
   * @param excludedPaths - repo-relative paths left out of the diff.
   * @returns one fingerprint per hunk.
   * @throws GitCommandFailedException when git cannot run.
   */
  fingerprintHunks(
    repositoryPath: string,
    from: string,
    to: string,
    excludedPaths: readonly string[],
  ): Promise<readonly IHunkFingerprint[]> {
    return this.patches.fingerprintHunks(repositoryPath, from, to, excludedPaths);
  }

  /**
   * Sets local branches back to earlier commits in one transaction, each compare-and-swapped from
   * its expected tip (see {@link ScratchWorktreeService.resetBranches}). It is the one local rewind
   * (the custom-code invariant's reset); nothing is pushed.
   *
   * @param repositoryPath - the repository's working directory.
   * @param resets - each branch, the tip it must be at, and the commit it is set to.
   * @returns once every branch points at its target.
   * @throws GitCommandFailedException when a branch is checked out or has moved: none is reset.
   */
  resetBranches(repositoryPath: string, resets: readonly IBranchReset[]): Promise<void> {
    return this.scratchWorktrees.resetBranches(repositoryPath, resets);
  }

  /**
   * Lists the files a merge left unmerged in a worktree.
   *
   * @param worktreeDirectory - the worktree.
   * @returns their repo-relative paths, sorted; empty when there is none.
   */
  private async listUnmergedPaths(worktreeDirectory: string): Promise<readonly string[]> {
    const printed = await this.commands.readSucceeding(worktreeDirectory, [
      'diff',
      '--name-only',
      '--diff-filter=U',
      '-z',
    ]);
    return printed
      .split('\0')
      .filter((path) => path !== '')
      .sort();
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
    await this.commands.runSucceeding(
      worktreeDirectory,
      ['commit', '--quiet', '-m', this.commands.formatCommitMessage(message)],
      environment,
    );
    return this.resolveRevision(worktreeDirectory, 'HEAD');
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
