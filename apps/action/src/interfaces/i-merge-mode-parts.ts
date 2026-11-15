import type { IStainlexCore } from '@stainlex/core';

import type { ActionInputService } from '../services/action-input.service.js';
import type { CommitMessageBlockService } from '../services/commit-message-block.service.js';
import type { PreviewCommentService } from '../services/preview-comment.service.js';

/**
 * What the `merge` mode runs on (M6 task 590).
 */
export interface IMergeModeParts {
  /** Lists the targets, diffs for a computed message, then builds and integrates. */
  stainlexCore: Pick<IStainlexCore, 'build' | 'diff' | 'describeWorkspace'>;
  /** Raises the Notes for set inputs merge mode does not use, and connects to the forge. */
  actionInputService: ActionInputService;
  /** Reads the edited commit-message blocks out of the preview comment. */
  commitMessageBlockService: CommitMessageBlockService;
  /** Writes the computed commit message, the same one the preview proposed (574). */
  previewCommentService: Pick<PreviewCommentService, 'writeCommitMessage'>;
  /** The checkout the run starts in, at the merge commit; the config and spec are found from it. */
  startDirectory: string;
}
