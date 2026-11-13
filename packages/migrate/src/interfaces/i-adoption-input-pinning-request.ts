import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionInputCandidate } from './i-adoption-input-candidate.js';
import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `AdoptionInputPinningService` pins the inputs of: the repository with its layout, and what
 * the flags gave.
 */
export interface IAdoptionInputPinningRequest {
  /** The Stainless-generated repository, read only. */
  repositoryPath: string;
  /** Its layout: G0 is the tip of `generatedRef`, and `stats` is G0's `.stats.yml`. */
  layout: IAdoptionLayout;
  /** The candidate measured from `--spec` and `--config`; `null` when they were not given or did not load. */
  candidate: IAdoptionInputCandidate | null;
  /** The config repository (`--config-repo`), read only; `null` when none was given. */
  configRepositoryPath: string | null;
  /** Receives `Adoption/InputHashMismatch` and `Adoption/InputsUnpinned`. */
  collector: DiagnosticCollector;
}
