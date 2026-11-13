import { createHash } from 'node:crypto';

import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import type { ICommitWindow } from '../interfaces/i-commit-window.js';
import type { IDatedCommit } from '../interfaces/i-dated-commit.js';
import type { GitCommandService } from './git-command.service.js';

/** One `git log` line: the hash, the committer seconds and the parents, separated by tabs. */
const datedCommitFormat = '--format=%H%x09%ct%x09%P';

/**
 * Reads when commits were made and which commits changed given paths, and names the blobs a tree
 * holds by their git object id, so a file can be compared with a revision's copy without reading
 * the copy's bytes (F46 `adopt`, the input-pinning ladder's rung 4).
 *
 * @remarks
 * - Read-only: every command reads git's object and ref stores, so a bare mirror works and nothing
 *   is written, fetched or cloned.
 * - Every command pins discovery to the repository (a plain directory inside another repository is
 *   refused, not read as that repository) and sets `GIT_OPTIONAL_LOCKS=0`.
 * - A list longer than the kept output raises instead of returning a cut list.
 */
export class GitPathHistoryService {
  /**
   * @param commands - runs each git command, isolated and with the fixed options.
   */
  constructor(private readonly commands: GitCommandService) {}

  /**
   * Reads a commit's committer time and first parent.
   *
   * @param repositoryPath - the repository's working directory (a bare mirror's directory works).
   * @param revision - the commit, branch or other revision to read.
   * @returns the commit, dated.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run.
   */
  async readDatedCommit(repositoryPath: string, revision: string): Promise<IDatedCommit> {
    const commit = await this.resolveCommit(repositoryPath, revision);
    const gitArguments = ['log', '-1', datedCommitFormat, commit];
    const [dated] = await this.readDatedLog(repositoryPath, gitArguments);
    if (dated === undefined) {
      throw new GitCommandFailedException(repositoryPath, gitArguments, 'it printed nothing');
    }
    return dated;
  }

  /**
   * Lists the commits reachable from a revision that change any of the paths, within a window of
   * committer time.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the newest end of the history.
   * @param paths - POSIX paths from the repository root.
   * @param window - the committer-time span to keep.
   * @returns the commits, newest first, in git's order.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run, or the list is longer than the kept
   *   output.
   * @remarks
   * Git's `--since` and `--until` only narrow the walk; the window is checked again here on each
   * commit's committer seconds, so the result never holds a commit outside it.
   */
  async listCommitsChanging(
    repositoryPath: string,
    revision: string,
    paths: readonly string[],
    window: ICommitWindow,
  ): Promise<readonly IDatedCommit[]> {
    const tip = await this.resolveCommit(repositoryPath, revision);
    const { afterSeconds, untilSeconds } = window;
    const since = afterSeconds === null ? [] : [`--since=@${String(afterSeconds + 1)}`];
    const commits = await this.readDatedLog(repositoryPath, [
      'log',
      datedCommitFormat,
      ...since,
      `--until=@${String(untilSeconds)}`,
      tip,
      '--',
      ...paths,
    ]);
    return commits.filter(
      ({ committedAtSeconds }) =>
        committedAtSeconds <= untilSeconds &&
        (afterSeconds === null || committedAtSeconds > afterSeconds),
    );
  }

  /**
   * Reads the object id of the blob at a path in a revision's tree.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the commit, tag or branch whose tree is read.
   * @param filePath - the file's POSIX path from the repository root.
   * @returns the blob's id, or `null` when the tree has no blob there.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run.
   */
  async readBlobId(
    repositoryPath: string,
    revision: string,
    filePath: string,
  ): Promise<string | null> {
    const commit = await this.resolveCommit(repositoryPath, revision);
    const gitArguments = ['ls-tree', commit, '--', filePath];
    const outcome = await this.commands.runGit(
      repositoryPath,
      gitArguments,
      this.pinRead(repositoryPath),
    );
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    const [, type, objectId] = outcome.stdout.trim().split(/\s+/);
    return type === 'blob' && objectId !== undefined ? objectId : null;
  }

  /**
   * Computes the object id git gives a blob of these bytes, as `git hash-object` would, without
   * running git or writing an object.
   *
   * @param rawBytes - the file exactly as read, line endings included.
   * @returns 40 lowercase hex characters (a SHA-1 repository's object id).
   * @remarks
   * A SHA-256 repository's ids never equal it, so a comparison there reads as a difference, never
   * as a false match.
   */
  computeBlobId(rawBytes: Uint8Array): string {
    return createHash('sha1')
      .update(`blob ${String(rawBytes.byteLength)}\0`)
      .update(rawBytes)
      .digest('hex');
  }

  /**
   * Resolves a revision to the commit it names.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - a branch, tag, commit or other revision.
   * @returns the full commit hash.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run, or `repositoryPath` is not itself a
   *   repository.
   * @remarks
   * Not the shared `findCommit`: this lookup is pinned like every other read here, so a plain
   * directory inside another repository is refused before anything is read from that repository.
   * `rev-parse --verify --quiet` exits `1`, printing nothing, for a missing revision.
   */
  private async resolveCommit(repositoryPath: string, revision: string): Promise<string> {
    const gitArguments = [
      'rev-parse',
      '--verify',
      '--quiet',
      '--end-of-options',
      `${revision}^{commit}`,
    ];
    const outcome = await this.commands.runGit(
      repositoryPath,
      gitArguments,
      this.pinRead(repositoryPath),
    );
    if (outcome.exitCode === 1 && outcome.stderr.trim() === '' && outcome.spawnError === null) {
      throw new RevisionNotFoundException(repositoryPath, revision);
    }
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    return outcome.stdout.trim();
  }

  /**
   * Runs a `git log` that prints {@link datedCommitFormat} lines and reads them.
   *
   * @param repositoryPath - the repository's working directory.
   * @param gitArguments - the `log` subcommand and its arguments.
   * @returns the commits, in git's order.
   * @throws GitCommandFailedException when git fails or its output was cut.
   */
  private async readDatedLog(
    repositoryPath: string,
    gitArguments: readonly string[],
  ): Promise<IDatedCommit[]> {
    const outcome = await this.commands.runGit(
      repositoryPath,
      gitArguments,
      this.pinRead(repositoryPath),
    );
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    if (outcome.isOutputCut) {
      throw new GitCommandFailedException(
        repositoryPath,
        gitArguments,
        'it listed too many commits',
      );
    }
    return outcome.stdout
      .split(/\r?\n/)
      .filter((line) => line !== '')
      .map((line) => {
        const [commit = '', seconds = '', parents = ''] = line.split('\t');
        const [parent = null] = parents.split(' ').filter((hash) => hash !== '');
        return { commit, parent, committedAtSeconds: Number(seconds) };
      });
  }

  /**
   * The environment of every read: discovery pinned to the repository, and no optional locks.
   *
   * @param repositoryPath - the directory the command runs in.
   * @returns the environment.
   */
  private pinRead(repositoryPath: string): Readonly<Record<string, string>> {
    return { ...this.commands.pinDiscovery(repositoryPath), GIT_OPTIONAL_LOCKS: '0' };
  }
}
