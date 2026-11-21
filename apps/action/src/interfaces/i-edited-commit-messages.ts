import type { IDiagnostic } from '@stainlex/diagnostics';

import type { ICommitMessageBlock } from './i-commit-message-block.js';

/**
 * What the `merge` mode read from the preview comment's editable blocks (M6 task 590).
 */
export interface IEditedCommitMessages {
  /** The blocks, in the comment's order; empty when there is no comment or it could not be read. */
  blocks: readonly ICommitMessageBlock[];
  /** One `Action/CommitMessageUnreadable` Warning when the blocks could not be read, else none. */
  diagnostics: readonly IDiagnostic[];
}
