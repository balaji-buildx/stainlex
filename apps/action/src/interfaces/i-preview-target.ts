import type { IPreviewArtefact } from './i-preview-artefact.js';

/**
 * One target's block of the preview comment (F40, M6 task 587).
 */
export interface IPreviewTarget {
  /** The target name, for example `typescript`. */
  target: string;
  /**
   * The proposed commit message for this SDK, which the comment shows in an editable block and the
   * `merge` mode reads back (590): the deterministic message of `CommitMessageService` (574). `null`
   * under `multiple_commit_messages: false`, where the comment's one block serves every SDK.
   */
  commitMessage: string | null;
  /** The packaged preview, or `null` when it could not be packed (`Action/ArtefactPackFailed`). */
  artefact: IPreviewArtefact | null;
}
