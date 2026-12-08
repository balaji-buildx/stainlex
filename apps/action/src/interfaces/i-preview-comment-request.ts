import type { IDiffOutcome } from '@stainlex/core';

import type { IPreviewTarget } from './i-preview-target.js';

/**
 * What the preview comment is composed from (M6 task 587).
 */
export interface IPreviewCommentRequest {
  /** The diff of base and head, with both side builds' own findings. */
  outcome: IDiffOutcome;
  /** The pull request's head branch. */
  headRef: string;
  /** The one message for every SDK under `multiple_commit_messages: false`, else `null`. */
  commitMessage: string | null;
  /** One block per target, in target order. */
  targets: readonly IPreviewTarget[];
}
