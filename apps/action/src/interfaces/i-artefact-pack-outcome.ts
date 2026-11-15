import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IPreviewArtefact } from './i-preview-artefact.js';

/**
 * How packing one target's preview artefact ended (M6 task 587).
 */
export interface IArtefactPackOutcome {
  /** The artefact, or `null` when it could not be packed. */
  artefact: IPreviewArtefact | null;
  /** `Action/ArtefactPackFailed` or `Toolchain/NotFound` when it could not be packed; else none. */
  diagnostics: readonly IDiagnostic[];
}
