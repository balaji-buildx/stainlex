import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IPreviewComment } from './i-preview-comment.js';

/**
 * What one preview build produced (F40, M6 task 587): the comment document it wrote and the
 * diagnostics `fail_on` judges.
 */
export interface IPreviewResult {
  /** The document written to `preview-comment.json`. */
  comment: IPreviewComment;
  /** The unacknowledged breaks, the introduced diagnostics and the packing failures. */
  diagnostics: readonly IDiagnostic[];
}
