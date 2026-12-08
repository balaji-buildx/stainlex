import type { IProcessRunner } from '@stainlex/writer-kit';

import { mergeReadBatchSize } from '../constants/git-command-limits.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import { GitCommandService } from './git-command.service.js';

/**
 * Reads commits for a release (F38): each commit's whole message, and the commits a release
 * covers, merged branches included.
 *
 * @remarks
 * Every command runs through {@link GitCommandService}. Nothing here writes to the repository. A
 * read whose output git's runner had to cut raises instead of returning the kept part: the runner
 * keeps the end of the output, so a cut message would lose its subject and a cut list its oldest
 * commits.
 */
export class GitCommitReaderService {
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
   * Reads a commit's whole message: its subject, body and footers.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the commit, branch or other revision to read.
   * @returns the message as written, without the newline git ends it with.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run, or when the message is longer than the
   *   kept output.
   */
  async readCommitMessage(repositoryPath: string, revision: string): Promise<string> {
    const commit = await this.resolveCommit(repositoryPath, revision);
    const message = await this.readStdout(repositoryPath, ['log', '-1', '--format=%B', commit]);
    return message.trim();
  }

  /**
   * Lists the commits a release covers: the first-parent commits after a base, and, for each
   * merge among them, the commits it brought in.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - the newest end of the history.
   * @param base - the commit the list starts after; it and its ancestors are left out.
   * @returns the full hashes, oldest first, each once. A merge commit follows the commits it
   *   brought in; empty when `revision` is `base` or behind it.
   * @throws RevisionNotFoundException when the repository has no such commit.
   * @throws GitCommandFailedException when git cannot run, or a list is longer than the kept output.
   * @remarks
   * A merge brings in the commits reachable from its other parents and not from its first parent
   * (and not from `base`, which is already released). The first-parent chain alone would show a
   * merged branch's commits never, so a `feat!` merged from `generated` or from a conflict-review
   * branch would not count. A commit reachable through two merges is listed at its first place.
   */
  async listCommitsIncludingMerged(
    repositoryPath: string,
    revision: string,
    base: string,
  ): Promise<readonly string[]> {
    const [tip, baseCommit] = await Promise.all([
      this.resolveCommit(repositoryPath, revision),
      this.resolveCommit(repositoryPath, base),
    ]);
    const range = [tip, `^${baseCommit}`];
    const chain = ['--first-parent', '--reverse', ...range];
    const [firstParentCommits, mergeCommits] = await Promise.all([
      this.readOutput(repositoryPath, ['rev-list', ...chain]),
      this.readOutput(repositoryPath, ['rev-list', '--merges', ...chain]),
    ]);
    const broughtIn: string[][] = [];
    for await (const batch of this.readBroughtInBatches(repositoryPath, baseCommit, mergeCommits)) {
      broughtIn.push(...batch);
    }
    const groupByMerge = new Map(
      mergeCommits.map((merge, index) => [merge, broughtIn[index] ?? []]),
    );
    const groups = firstParentCommits.map((commit) => groupByMerge.get(commit) ?? [commit]);
    return [...new Set(groups.flat())];
  }

  /**
   * Reads what each merge brought in, one batch of merges at a time, so a history with many merges
   * never has more than {@link mergeReadBatchSize} git processes alive at once.
   *
   * @param repositoryPath - the repository's working directory.
   * @param baseCommit - the commit already released; what it holds is left out.
   * @param merges - the merge commits, oldest first.
   * @yields each batch's lists, one per merge and in the order of `merges`; each list ends with its
   *   merge commit.
   * @throws GitCommandFailedException when a list is longer than the kept output.
   */
  private async *readBroughtInBatches(
    repositoryPath: string,
    baseCommit: string,
    merges: readonly string[],
  ): AsyncGenerator<string[][]> {
    for (let start = 0; start < merges.length; start += mergeReadBatchSize) {
      yield Promise.all(
        merges
          .slice(start, start + mergeReadBatchSize)
          .map((merge) =>
            this.readOutput(repositoryPath, [
              'rev-list',
              '--topo-order',
              '--reverse',
              merge,
              `^${merge}^1`,
              `^${baseCommit}`,
            ]),
          ),
      );
    }
  }

  /**
   * Resolves a revision to the commit it names.
   *
   * @param repositoryPath - the repository's working directory.
   * @param revision - a tag, a branch, a commit or any other revision git accepts.
   * @returns the full commit hash.
   * @throws RevisionNotFoundException when the repository has no such commit.
   */
  private async resolveCommit(repositoryPath: string, revision: string): Promise<string> {
    const commit = await this.commands.findCommit(repositoryPath, revision);
    if (commit === null) {
      throw new RevisionNotFoundException(repositoryPath, revision);
    }
    return commit;
  }

  /**
   * Runs one git command that must succeed and keep all its output, and splits it into lines.
   *
   * @param repositoryPath - the repository's working directory.
   * @param gitArguments - the subcommand and its arguments.
   * @returns stdout's lines, empty lines dropped.
   * @throws GitCommandFailedException when it fails or its output was cut.
   */
  private async readOutput(
    repositoryPath: string,
    gitArguments: readonly string[],
  ): Promise<string[]> {
    const stdout = await this.readStdout(repositoryPath, gitArguments);
    return stdout.split(/\r?\n/).filter((line) => line !== '');
  }

  /**
   * Runs one git command that must succeed and keep all its output.
   *
   * @param repositoryPath - the repository's working directory.
   * @param gitArguments - the subcommand and its arguments.
   * @returns stdout, untouched.
   * @throws GitCommandFailedException when it fails or its output was cut.
   */
  private async readStdout(
    repositoryPath: string,
    gitArguments: readonly string[],
  ): Promise<string> {
    const outcome = await this.commands.runGit(repositoryPath, gitArguments, {});
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    if (outcome.isOutputCut) {
      throw new GitCommandFailedException(repositoryPath, gitArguments, 'its output was too long');
    }
    return outcome.stdout;
  }
}
