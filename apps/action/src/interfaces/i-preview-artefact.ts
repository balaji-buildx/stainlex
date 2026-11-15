import type { PreviewArtefactKind } from '../enums/preview-artefact-kind.enum.js';

/**
 * One target's packaged preview: what was packed and where it is (F40, M6 task 587).
 */
export interface IPreviewArtefact {
  /** What the artefact is. */
  kind: PreviewArtefactKind;
  /** The packed files, relative to the preview's output directory, POSIX, sorted; none for a commit. */
  files: readonly string[];
  /** The branch the module commit is on (`codegen/preview/<ref>`), or `null` for packed files. */
  branch: string | null;
  /** The module commit, a full hash, or `null` for packed files. */
  commit: string | null;
}
