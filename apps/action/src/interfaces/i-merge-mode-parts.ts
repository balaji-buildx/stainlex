import type { IStainlexCore } from '@stainlex/core';

import type { ActionInputService } from '../services/action-input.service.js';
import type { CommitMessageBlockService } from '../services/commit-message-block.service.js';
import type { ComputedCommitMessageService } from '../services/computed-commit-message.service.js';

/**
 * What the `merge` mode runs on (M6 task 590).
 */
export interface IMergeModeParts {
  /** Builds and integrates. */
  stainlexCore: Pick<IStainlexCore, 'build'>;
  /** Raises the Notes for set inputs merge mode does not use, and connects to the forge. */
  actionInputService: ActionInputService;
  /** Reads the edited commit-message blocks out of the preview comment. */
  commitMessageBlockService: CommitMessageBlockService;
  /** Computes a target's message from the SDK-model diff, the same one the preview proposed (574). */
  computedCommitMessageService: Pick<ComputedCommitMessageService, 'writeMessages'>;
  /** The checkout the run starts in, at the merge commit; the config and spec are found from it. */
  startDirectory: string;
}
