import type { IBuildRequest } from '@stainlex/core';

import type { ICommitMessageBlock } from './i-commit-message-block.js';

/**
 * What a `merge` run's commit messages are made from (M6 task 590).
 */
export interface IMergeMessageBasis {
  /** The run's build request, which the fallback diff shares. */
  request: IBuildRequest;
  /** The blocks read from the preview comment; empty when there is none or it was unreadable. */
  blocks: readonly ICommitMessageBlock[];
  /** The merge commit; the fallback SDK-model diff runs from its first parent to the checkout. */
  mergeCommit: string;
  /** Whether each target gets its own computed message (`multiple_commit_messages`), or all share one. */
  isPerTarget: boolean;
}
