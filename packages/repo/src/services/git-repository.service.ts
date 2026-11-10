import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IChildProcessOutcome, IProcessRunner } from '@stainlex/writer-kit';

import {
  breakingChangeBaselineTag,
  defaultReleaseBranch,
} from '../constants/breaking-change-baseline.constant.js';
import {
  gitCommandTimeoutMs,
  gitOutputLimitChars,
} from '../constants/git-command-limits.constant.js';
import { gitIdentityEnvironment } from '../constants/git-identity.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';

/** Set before every subcommand, so a user's or system `core.autocrlf=true` never rewrites bytes. */
const lineEndingOverride: readonly string[] = ['-c', 'core.autocrlf=false'];

/** `git rev-parse --verify --quiet` exits `1`, printing nothing, when the revision does not exist. */
const revisionMissingExitCode = 1;

/**
 * Reads a git repository: resolves revisions, finds the breaking-change baseline and writes a
 * revision's tree to a directory. It never writes to the repository itself.
 *
 * @remarks
 * - Every command runs through `IProcessRunner`, the one spawn path, never a spawn of its own.
 * - Every command runs in an isolated environment, so a `GIT_DIR`, `GIT_INDEX_FILE` or
 *   `GIT_WORK_TREE` that a git hook exported (the pre-push `pnpm check`) cannot point it at another
 *   repository. The environment also drops the home directory, so no global config is read.
 * - Every command runs with `core.autocrlf=false` and {@link gitIdentityEnvironment}, so the bytes it
 *   writes and the identity it uses are the same on every machine (M6 plan, review focus 3).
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
   * @param targetDirectory - where the files go; created when missing. It should be empty: git
   *   refuses to overwrite a file already there, and that fails the command.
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
    const prefix = targetDirectory.replaceAll('\\', '/').replace(/\/?$/, '/');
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
   * @returns the commit of the `breaking-change-baseline` tag, else of the local release branch
   *   (`main`), else `null` for a repository with neither, such as a new SDK.
   * @throws GitCommandFailedException when git cannot run or `repositoryPath` is not a repository.
   * @remarks
   * Both are looked up by their full ref name, so a branch named like the tag, or a tag named like
   * the branch, can never stand in for the other.
   */
  async findBaseline(repositoryPath: string): Promise<string | null> {
    const [taggedCommit, releaseCommit] = await Promise.all([
      this.findCommit(repositoryPath, `refs/tags/${breakingChangeBaselineTag}`),
      this.findCommit(repositoryPath, `refs/heads/${defaultReleaseBranch}`),
    ]);
    return taggedCommit ?? releaseCommit;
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
   * Runs one git command in the repository, isolated, with `core.autocrlf=false` and the fixed
   * identity.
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
      args: [...lineEndingOverride, ...gitArguments],
      cwd: repositoryPath,
      environment: { ...gitIdentityEnvironment, ...environment },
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
