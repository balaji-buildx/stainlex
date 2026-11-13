import type { GitRepositoryService, IGitTrailer } from '@stainlex/repo';

import {
  breakingChangeFooterKeys,
  messageReadBatchSize,
} from '../constants/release-commits.constant.js';
import type { IConventionalCommit } from '../interfaces/i-conventional-commit.js';

/** The first line: `type(scope)!: description`. The colon is followed by exactly the space the spec requires. */
const headerPattern = /^([A-Za-z]+)(?:\(([^()\r\n]+)\))?(!)?: (\S.*)$/;

/** A footer's first line: `Key: value` or `Key #value`, the key a hyphenated word or `BREAKING CHANGE`. */
const footerPattern = /^(BREAKING CHANGE|[A-Za-z][A-Za-z0-9-]*)(?:: | #)(.*)$/;

/** A footer's key and its separator, so the value of `Refs #12` keeps its `#`. */
const footerSeparatorPattern = /^(BREAKING CHANGE|[A-Za-z][A-Za-z0-9-]*)(: | (?=#))/;

/**
 * Reads commit messages as Conventional Commits and lists the ones a release covers (F38).
 *
 * @remarks
 * A message that is not a Conventional Commit, a merge commit or a plain `Update README`, is
 * skipped: it neither bumps a version nor reaches the changelog. Whether Stainless's release tool
 * treats `Revert "..."` messages specially is UNCONFIRMED; they are skipped here too.
 */
export class ConventionalCommitService {
  /**
   * @param git - reads first-parent history and each commit's message.
   */
  constructor(private readonly git: GitRepositoryService) {}

  /**
   * Reads one commit message.
   *
   * @param message - the whole message: subject, body and footers.
   * @returns the commit, or `null` when the first line is not `type(scope)!: description`.
   * @remarks
   * Footers are the lines of the message's last paragraph when that paragraph starts with a
   * footer and is not the subject's own paragraph. A line indented under a footer continues it.
   * A `BREAKING CHANGE` or `BREAKING-CHANGE` footer, or a `!` before the colon, marks the commit
   * breaking.
   */
  parseMessage(message: string): IConventionalCommit | null {
    const lines = message.split(/\r?\n/);
    const header = headerPattern.exec(lines[0] ?? '');
    if (header === null) {
      return null;
    }
    const [, type = '', scope, bang, description = ''] = header;
    const footers = this.readFooters(lines);
    const hasBreakingFooter = footers.some((footer) =>
      breakingChangeFooterKeys.includes(footer.key),
    );
    return {
      type: type.toLowerCase(),
      scope: scope ?? null,
      isBreaking: bang !== undefined || hasBreakingFooter,
      description,
      footers,
    };
  }

  /**
   * Lists the Conventional Commits a release covers: the first-parent commits after a base.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param tip - the newest end of the history, usually `next`.
   * @param base - the last release's tag (`v<manifest version>`), or any revision; it and its
   *   ancestors are left out.
   * @returns the commits that parse, oldest first.
   * @throws RevisionNotFoundException when `tip` or `base` is not in the repository.
   * @throws GitCommandFailedException when git cannot run.
   * @remarks
   * Only the first-parent chain is read. A merge commit that brings `generated`'s history in is one
   * commit on it, and the commits it merged are never listed, so none is counted twice. A new SDK
   * has no manifest and no tag, and its first version needs no commits (`resolveNextVersion`).
   */
  async listCommitsSince(
    repositoryPath: string,
    tip: string,
    base: string,
  ): Promise<readonly IConventionalCommit[]> {
    const hashes = await this.git.listCommitsAfter(repositoryPath, tip, base);
    const batches: string[][] = [];
    for (let start = 0; start < hashes.length; start += messageReadBatchSize) {
      batches.push(hashes.slice(start, start + messageReadBatchSize));
    }
    const messages = await batches.reduce<Promise<string[]>>(
      async (readSoFar, batch) => [
        ...(await readSoFar),
        ...(await Promise.all(
          batch.map((hash) => this.git.readCommitMessage(repositoryPath, hash)),
        )),
      ],
      Promise.resolve([]),
    );
    return this.parseAll(messages);
  }

  /**
   * Parses messages in order and drops the ones that are not Conventional Commits.
   *
   * @param messages - commit messages, oldest first.
   * @returns the parsed commits, in the same order.
   */
  private parseAll(messages: readonly string[]): IConventionalCommit[] {
    return messages.flatMap((message) => {
      const commit = this.parseMessage(message);
      return commit === null ? [] : [commit];
    });
  }

  /**
   * Reads the footers of a message's last paragraph.
   *
   * @param lines - the message's lines, the subject first.
   * @returns the footers in order; empty when the last paragraph is the subject's or starts with prose.
   */
  private readFooters(lines: readonly string[]): IGitTrailer[] {
    const paragraphStart = this.findLastParagraphStart(lines);
    const paragraph = lines.slice(paragraphStart);
    if (paragraphStart < 1 || !footerPattern.test(paragraph[0] ?? '')) {
      return [];
    }
    return paragraph.reduce<IGitTrailer[]>((footers, line) => {
      const separator = footerSeparatorPattern.exec(line);
      const last = footers.at(-1);
      if (separator === null && last !== undefined) {
        return [...footers.slice(0, -1), { key: last.key, value: `${last.value}\n${line.trim()}` }];
      }
      return separator === null
        ? footers
        : [...footers, { key: separator[1] ?? '', value: line.slice(separator[0].length).trim() }];
    }, []);
  }

  /**
   * Finds where the last paragraph starts.
   *
   * @param lines - the message's lines.
   * @returns the index of its first line; `0` when the whole message is one paragraph.
   */
  private findLastParagraphStart(lines: readonly string[]): number {
    let end = lines.length;
    while (end > 0 && lines[end - 1]?.trim() === '') {
      end -= 1;
    }
    let start = end;
    while (start > 0 && lines[start - 1]?.trim() !== '') {
      start -= 1;
    }
    return start;
  }
}
