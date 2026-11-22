import type { ICommitMessageBlock } from './i-commit-message-block.js';

/**
 * A block read from the comment's lines and where the next unread line is.
 */
export interface ICommitMessageBlockRead {
  /** The block that was read. */
  block: ICommitMessageBlock;
  /** The index of the first line after the block's closing fence. */
  nextLine: number;
}
