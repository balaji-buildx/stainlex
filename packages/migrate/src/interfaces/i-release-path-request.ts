import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `AdoptionReleasePathService` writes the manifest version into T1 from.
 */
export interface IReleasePathRequest {
  /** The scratch clone, whose working tree holds T1. */
  repositoryPath: string;
  /** The layout: the integrated branch's ref the release files are read at, and G0's. */
  layout: IAdoptionLayout;
  /** Receives `Release/ExtraFileNotUpdated` (Warning). */
  collector: DiagnosticCollector;
}
