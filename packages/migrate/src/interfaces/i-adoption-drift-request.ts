import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { IFormatter } from '@stainlex/writer-kit';

import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `adopt`'s drift classification (step 4) reads: the scratch clone once T1 is written over G0.
 */
export interface IAdoptionDriftRequest {
  /** The scratch clone, whose working tree holds T1 (`AdoptionWorkspaceService.writeRegeneratedTree`). */
  clonePath: string;
  /** The repository's layout, whose `generatedRef` is G0 and whose `integratedRef` is N0. */
  layout: IAdoptionLayout;
  /** The target T1 was built for, as the surface readers name it (`typescript`). */
  target: string;
  /**
   * The target's pinned formatter, run over both sides of a file before the cosmetic comparison,
   * or `null` for a target formatted out of process, whose files are compared as they are.
   */
  formatter: IFormatter | null;
  /** Receives `Adoption/PublicSurfaceDrift`. */
  collector: DiagnosticCollector;
}
