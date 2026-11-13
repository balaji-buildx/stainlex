import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionInputCandidate } from './i-adoption-input-candidate.js';
import type { IAdoptionLayout } from './i-adoption-layout.js';
import type { IConfigRevision } from './i-config-revision.js';

/**
 * What `AdoptionInputPinningService` pins the inputs of: the repository with its layout, and what
 * the flags gave.
 */
export interface IAdoptionInputPinningRequest {
  /** The scratch clone of the Stainless-generated repository, read only. */
  repositoryPath: string;
  /** Its layout: G0 is the tip of `generatedRef`, and `stats` is G0's `.stats.yml`. */
  layout: IAdoptionLayout;
  /**
   * The candidate measured from `--spec` and `--config`, or else from rung 4's one config-repo
   * commit; `null` when neither was given or loaded.
   */
  candidate: IAdoptionInputCandidate | null;
  /** Where the config repository's (`--config-repo`) copied history is read; `null` when none was given. */
  configRevision: IConfigRevision | null;
  /** Receives `Adoption/InputHashMismatch` and `Adoption/InputsUnpinned`. */
  collector: DiagnosticCollector;
}
