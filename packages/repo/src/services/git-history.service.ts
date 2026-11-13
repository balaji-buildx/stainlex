import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import type { IGitTrailer } from '../interfaces/i-git-trailer.js';
import type { GitCommandService } from './git-command.service.js';

/**
 * Reads a repository's history: resolves revisions, finds trailers on a first-parent chain, merge
 * bases and the commits after a base (F37's trailer queue and conflict review). It never writes.
 *
 * @remarks
 * Reached through `GitRepositoryService.history`, which shares its isolated command runner.
 */
export class GitHistoryService {
  /**
   * @param commands - runs each git command, isolated and with the fixed options.
   */
  constructor(private readonly commands: GitCommandService) {}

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
   * Finds the newest commit on a revision's first-parent chain whose message has a trailer.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - where the walk starts.
   * @param trailerKey - the trailer's key; it must hold no regular-expression character but `-`.
   * @returns the commit's full hash, or `null` when no first-parent commit has a line starting
   *   `<key>: `.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run.
   */
  async findNewestTrailerCommit(
    repositoryPath: string,
    revision: string,
    trailerKey: string,
  ): Promise<string | null> {
    const commit = await this.readNewestWithTrailer(repositoryPath, revision, trailerKey, '%H');
    return commit === '' ? null : commit;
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
    const printed = await this.readNewestWithTrailer(
      repositoryPath,
      revision,
      trailerKey,
      `%(trailers:key=${trailerKey},valueonly)`,
    );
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
   * Prints the newest first-parent commit of a revision whose message has a line starting
   * `<key>: `, in a `git log` format.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - where the walk starts.
   * @param trailerKey - the trailer's key.
   * @param format - the `--format` to print it with.
   * @returns what git printed, trimmed; empty when no commit matches.
   */
  private async readNewestWithTrailer(
    repositoryPath: string,
    revision: string,
    trailerKey: string,
    format: string,
  ): Promise<string> {
    const tip = await this.resolveRevision(repositoryPath, revision);
    return this.commands.readSucceeding(repositoryPath, [
      'log',
      '--first-parent',
      '--max-count=1',
      `--grep=^${trailerKey}: `,
      `--format=${format}`,
      tip,
    ]);
  }
}
