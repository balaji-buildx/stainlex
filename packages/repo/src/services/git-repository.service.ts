import { cp, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

import type { IChildProcessOutcome, IProcessRunner } from '@stainlex/writer-kit';

import {
  breakingChangeBaselineTag,
  releaseBranchRemote,
} from '../constants/breaking-change-baseline.constant.js';
import {
  gitCommandTimeoutMs,
  gitOutputLimitChars,
  pushAttemptLimit,
} from '../constants/git-command-limits.constant.js';
import { gitIdentityEnvironment } from '../constants/git-identity.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { PushRejectedException } from '../exceptions/push-rejected.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import type { IGitCommitMessage } from '../interfaces/i-git-commit-message.js';
import type { IGitTrailer } from '../interfaces/i-git-trailer.js';

/** Set before every subcommand, so a user's or system `core.autocrlf=true` never rewrites bytes. */
const lineEndingOverride: readonly string[] = ['-c', 'core.autocrlf=false'];

/**
 * Set in every command's environment, so git reads no system gitconfig: its output never depends on
 * the machine (a system `core.autocrlf`, `core.eol` or filter), only on the repository and the
 * options set here. With the isolated environment dropping `HOME`, no global config is read either.
 */
const noSystemConfigEnvironment: Readonly<Record<string, string>> = { GIT_CONFIG_NOSYSTEM: '1' };

/** Pins git's messages to English, so the stderr that is parsed or reported never depends on the machine (ON-35). */
const stableLocaleEnvironment: Readonly<Record<string, string>> = { LC_ALL: 'C', LANGUAGE: 'C' };

/** `git rev-parse --verify --quiet` exits `1`, printing nothing, when the revision does not exist. */
const revisionMissingExitCode = 1;

/** Printed by `git push` on stderr, in the pinned locale, for a ref the remote refused or turned away. */
const pushRejectionPattern = /\[(?:remote )?rejected\]/;

/**
 * Reads a git repository: resolves revisions, finds the breaking-change baseline and writes a
 * revision's tree to a directory. It writes to the repository only through `commitTree`, `fetch` and
 * `pushFastForward`, and none of them can rewrite history: a commit is added on top of a branch's
 * tip and a push is fast-forward only (F37).
 *
 * @remarks
 * - Every command runs through `IProcessRunner`, the one spawn path, never a spawn of its own.
 * - Every command runs in an isolated environment, so a `GIT_DIR`, `GIT_INDEX_FILE` or
 *   `GIT_WORK_TREE` that a git hook exported (the pre-push `pnpm check`) cannot point it at another
 *   repository. The environment also drops the home directory, so no global config is read.
 * - Every command runs with `core.autocrlf=false` and {@link gitIdentityEnvironment}, so the bytes it
 *   writes and the identity it uses are the same on every machine (M6 plan, review focus 3), and
 *   with `GIT_CONFIG_NOSYSTEM=1`, so no system gitconfig is read.
 * - Every command passes `-c safe.directory=<the repository's absolute path>`. Git refuses a
 *   repository owned by another user ("dubious ownership", as in a CI container whose checkout
 *   belongs to the runner's user) unless `safe.directory` names it, and it honours that key only
 *   from protected config, which includes the command line. With no global config read, the command
 *   line is the one place it can come from, and naming the one repository trusts nothing else.
 */
export class GitRepositoryService {
  /**
   * @param runner - runs each git command.
   * @param gitExecutable - the git to run: `git` from `PATH`, or an absolute path.
   */
  constructor(
    private readonly runner: IProcessRunner,
    private readonly gitExecutable: string,
  ) {}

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
    const commit = await this.findCommit(repositoryPath, revision);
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
      await this.runSucceeding(repositoryPath, ['read-tree', commit], indexEnvironment);
      await this.runSucceeding(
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
      this.findCommit(repositoryPath, `refs/tags/${breakingChangeBaselineTag}`),
      this.findCommit(repositoryPath, `refs/heads/${releaseBranch}`),
      this.findCommit(repositoryPath, `refs/remotes/${releaseBranchRemote}/${releaseBranch}`),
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
    await this.runSucceeding(repositoryPath, ['fetch', remote], {});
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
      await this.runSucceeding(repositoryPath, addArguments, hooksOff);
      if (!(await this.stageTree(scratchDirectory, treeDirectory))) {
        return null;
      }
      const commit = await this.commitStaged(scratchDirectory, message, hooksOff);
      await this.runSucceeding(repositoryPath, ['update-ref', branchRef, commit, tip], hooksOff);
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
    const printed = await this.readSucceeding(repositoryPath, [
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
      const outcome = await this.runGit(repositoryPath, gitArguments, {});
      if (!this.isPushRejected(outcome)) {
        this.assertSucceeded(repositoryPath, gitArguments, outcome);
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
   * Looks a revision up as a commit.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the revision to look up. `--end-of-options` keeps one that starts with `-`
   *   from being read as an option.
   * @returns the full commit hash, or `null` when the repository has no such commit.
   * @throws GitCommandFailedException when git fails for any other reason.
   */
  private async findCommit(repositoryPath: string, revision: string): Promise<string | null> {
    const gitArguments = [
      'rev-parse',
      '--verify',
      '--quiet',
      '--end-of-options',
      `${revision}^{commit}`,
    ];
    const outcome = await this.runGit(repositoryPath, gitArguments, {});
    if (this.isRevisionMissing(outcome)) {
      return null;
    }
    this.assertSucceeded(repositoryPath, gitArguments, outcome);
    return outcome.stdout.trim();
  }

  /**
   * Runs one git command and fails unless it exits `0`.
   *
   * @param repositoryPath - the repository's working directory.
   * @param gitArguments - the subcommand and its arguments.
   * @param environment - variables the command needs on top of the fixed identity.
   * @returns once the command has succeeded.
   * @throws GitCommandFailedException when it does not.
   */
  private async runSucceeding(
    repositoryPath: string,
    gitArguments: readonly string[],
    environment: Readonly<Record<string, string>>,
  ): Promise<void> {
    const outcome = await this.runGit(repositoryPath, gitArguments, environment);
    this.assertSucceeded(repositoryPath, gitArguments, outcome);
  }

  /**
   * Runs one git command, fails unless it exits `0`, and returns what it printed.
   *
   * @param repositoryPath - the repository's working directory.
   * @param gitArguments - the subcommand and its arguments.
   * @returns stdout, trimmed.
   * @throws GitCommandFailedException when the command does not succeed.
   */
  private async readSucceeding(
    repositoryPath: string,
    gitArguments: readonly string[],
  ): Promise<string> {
    const outcome = await this.runGit(repositoryPath, gitArguments, {});
    this.assertSucceeded(repositoryPath, gitArguments, outcome);
    return outcome.stdout.trim();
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
    const worktrees = await this.readSucceeding(repositoryPath, [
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
    await this.runSucceeding(worktreeDirectory, ['add', '--all'], {});
    const stagedFiles = await this.readSucceeding(worktreeDirectory, [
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
    await this.runSucceeding(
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
    await this.runGit(repositoryPath, removeArguments, {});
    await rm(scratchRoot, { recursive: true, force: true });
    await this.runGit(repositoryPath, ['worktree', 'prune'], {});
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

  /**
   * Runs one git command in the repository, isolated, with no system config, `core.autocrlf=false`,
   * the repository marked safe, and the fixed identity.
   *
   * @param repositoryPath - the repository's working directory.
   * @param gitArguments - the subcommand and its arguments.
   * @param environment - variables the command needs on top of the fixed identity.
   * @returns how the command ended.
   */
  private runGit(
    repositoryPath: string,
    gitArguments: readonly string[],
    environment: Readonly<Record<string, string>>,
  ): Promise<IChildProcessOutcome> {
    return this.runner.run({
      command: this.gitExecutable,
      args: [
        ...lineEndingOverride,
        '-c',
        `safe.directory=${resolve(repositoryPath).replaceAll('\\', '/')}`,
        ...gitArguments,
      ],
      cwd: repositoryPath,
      environment: {
        ...noSystemConfigEnvironment,
        ...stableLocaleEnvironment,
        ...gitIdentityEnvironment,
        ...environment,
      },
      timeoutMs: gitCommandTimeoutMs,
      outputLimitChars: gitOutputLimitChars,
      isEnvironmentIsolated: true,
    });
  }

  /**
   * Tells a `rev-parse --verify --quiet` that found no such revision from one that failed.
   *
   * @param outcome - how the command ended.
   * @returns whether it ran and exited `1` with nothing on stderr.
   */
  private isRevisionMissing(outcome: IChildProcessOutcome): boolean {
    return (
      outcome.spawnError === null &&
      !outcome.timedOut &&
      outcome.exitCode === revisionMissingExitCode &&
      outcome.stderr.trim() === ''
    );
  }

  /**
   * Fails unless a git command started and exited `0`.
   *
   * @param repositoryPath - the repository it ran in.
   * @param gitArguments - the subcommand and its arguments, for the message.
   * @param outcome - how it ended.
   * @throws GitCommandFailedException with the reason, when it did not succeed.
   */
  private assertSucceeded(
    repositoryPath: string,
    gitArguments: readonly string[],
    outcome: IChildProcessOutcome,
  ): void {
    if (outcome.spawnError !== null) {
      throw new GitCommandFailedException(repositoryPath, gitArguments, outcome.spawnError);
    }
    if (outcome.timedOut) {
      throw new GitCommandFailedException(
        repositoryPath,
        gitArguments,
        `it ran longer than ${gitCommandTimeoutMs} ms`,
      );
    }
    if (outcome.exitCode !== 0) {
      const detail = outcome.stderr.trim();
      const reason = detail === '' ? `it exited ${String(outcome.exitCode)}` : detail;
      throw new GitCommandFailedException(repositoryPath, gitArguments, reason);
    }
  }
}
