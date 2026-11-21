import {
  commitMessageBlockMarker,
  commitMessageFenceInfo,
  minimumFenceLength,
} from '../constants/preview-comment-markdown.constant.js';
import { PreviewCommentBlockMalformedException } from '../exceptions/preview-comment-block-malformed.exception.js';
import type { ICommitMessageBlock } from '../interfaces/i-commit-message-block.js';
import type { ICommitMessageBlockRead } from '../interfaces/i-commit-message-block-read.js';

/** A marker line, with the target's percent-encoding captured when the block is one SDK's. */
const markerPattern = new RegExp(`^<!-- ${commitMessageBlockMarker}(?: target=([^\\s]+))? -->$`);

/** A fence line that opens a block: backticks and the info string, nothing else. */
const openingFencePattern = new RegExp(
  `^(\`{${String(minimumFenceLength)},})${commitMessageFenceInfo}\\s*$`,
);

/** A line of backticks alone, which closes a fence at least as long. */
const closingFencePattern = /^(`+)\s*$/;

/**
 * Writes and reads the editable commit-message blocks of the preview comment (F40, M6 task 588).
 *
 * @remarks
 * - One class holds both directions so the format is declared once: `writeBlock` is what the
 *   renderer puts in the comment and `readBlocks` is what the `merge` mode (590) reads back after a
 *   person has edited it.
 * - A block is a marker line (an HTML comment, invisible when rendered) and a fenced `text` block.
 *   The fence is one backtick longer than any run in the message, so a message cannot close its own
 *   fence, and the reader consumes a block whole, so a marker-shaped line inside a message is text.
 * - Reading never guesses: a marker without a closed fence raises
 *   `PreviewCommentBlockMalformedException` rather than merging a half-read message.
 */
export class CommitMessageBlockService {
  /**
   * Writes one block.
   *
   * @param target - the target the message is for, or `null` for the one message every SDK shares.
   * @param message - the message; trailing newlines are dropped.
   * @returns the block's lines joined with LF, with no trailing newline.
   */
  writeBlock(target: string | null, message: string): string {
    const text = message.replace(/\n+$/, '');
    const longestRun = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
    const fence = '`'.repeat(Math.max(minimumFenceLength, longestRun + 1));
    const targetPart = target === null ? '' : ` target=${encodeURIComponent(target)}`;
    return [
      `<!-- ${commitMessageBlockMarker}${targetPart} -->`,
      `${fence}${commitMessageFenceInfo}`,
      ...(text === '' ? [] : [text]),
      fence,
    ].join('\n');
  }

  /**
   * Reads every block in a comment body, in the order they appear.
   *
   * @param body - the comment's Markdown, which may have CRLF line endings after a web edit.
   * @returns the blocks; empty when the body has none.
   * @throws PreviewCommentBlockMalformedException when a marker has no opening fence, the fence
   *   never closes, the target is not valid percent-encoding, or a block repeats the target (or the
   *   shared message) of one before it, since either message could be the one a person meant.
   */
  readBlocks(body: string): ICommitMessageBlock[] {
    const lines = body.replaceAll('\r\n', '\n').split('\n');
    const blocks: ICommitMessageBlock[] = [];
    let index = 0;
    while (index < lines.length) {
      const marker = markerPattern.exec(lines[index] ?? '');
      if (marker === null) {
        index += 1;
        continue;
      }
      const read = this.readBlock(lines, index, marker[1]);
      if (blocks.some(({ target }) => target === read.block.target)) {
        throw new PreviewCommentBlockMalformedException(
          index + 1,
          'repeats the commit message of a block before it',
        );
      }
      blocks.push(read.block);
      index = read.nextLine;
    }
    return blocks;
  }

  /**
   * Reads the block whose marker is at one line.
   *
   * @param lines - the comment's lines.
   * @param markerIndex - the 0-based index of the marker line.
   * @param encodedTarget - the marker's target as written, or `undefined` for the shared block.
   * @returns the block and where reading resumes.
   * @throws PreviewCommentBlockMalformedException when the block cannot be read.
   */
  private readBlock(
    lines: readonly string[],
    markerIndex: number,
    encodedTarget: string | undefined,
  ): ICommitMessageBlockRead {
    const markerLine = markerIndex + 1;
    const opening = openingFencePattern.exec(lines[markerIndex + 1] ?? '');
    if (opening === null) {
      throw new PreviewCommentBlockMalformedException(
        markerLine,
        'has no opening fence after its marker',
      );
    }
    const fenceLength = opening[1]?.length ?? minimumFenceLength;
    const first = markerIndex + 2;
    const closing = lines.findIndex(
      (line, index) =>
        index >= first && (closingFencePattern.exec(line)?.[1]?.length ?? 0) >= fenceLength,
    );
    if (closing === -1) {
      throw new PreviewCommentBlockMalformedException(markerLine, 'is never closed');
    }
    return {
      block: {
        target: this.decodeTarget(encodedTarget, markerLine),
        message: lines.slice(first, closing).join('\n'),
      },
      nextLine: closing + 1,
    };
  }

  /**
   * Decodes a marker's target.
   *
   * @param encodedTarget - the target as written, or `undefined` for the shared block.
   * @param markerLine - the marker's 1-based line, for the error.
   * @returns the target, or `null` for the shared block.
   * @throws PreviewCommentBlockMalformedException when the text is not valid percent-encoding.
   */
  private decodeTarget(encodedTarget: string | undefined, markerLine: number): string | null {
    if (encodedTarget === undefined) {
      return null;
    }
    try {
      return decodeURIComponent(encodedTarget);
    } catch {
      throw new PreviewCommentBlockMalformedException(
        markerLine,
        'names a target that is not valid percent-encoding',
      );
    }
  }
}
