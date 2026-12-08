import type { IDiffRequest } from '@stainlex/core';

/**
 * A preview run's resolved inputs (M6 task 587).
 */
export interface IPreviewContext {
  /**
   * The diff's request: the workspace, the base revision, the head as the working tree, and each
   * target's own SDK repository.
   */
  diffRequest: IDiffRequest;
  /** The pull request's head branch. */
  headRef: string;
  /** Where the comment, F41's result, the head's SDKs and the artefacts are written. */
  previewDirectory: string;
  /** Each target's absolute workspace output path, by target: its SDK repository when a clone. */
  outputPathByTarget: ReadonlyMap<string, string>;
  /** One commit message per SDK (`true`), or one for every SDK (`false`). */
  isCommitMessagePerTarget: boolean;
  /** Whether `preview-comment.json` is written: `make_comment`, and always under GitLab CI. */
  isCommentWritten: boolean;
}
