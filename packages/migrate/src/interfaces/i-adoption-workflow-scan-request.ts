import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `adopt`'s workflow step (step 8) scans.
 */
export interface IAdoptionWorkflowScanRequest {
  /** The scratch clone; the user's repository is never read here (P5). */
  repositoryPath: string;
  /** The repository's layout, whose `generatedRef` is G0 and whose `integratedRef` is N0. */
  layout: IAdoptionLayout;
  /** Receives `Adoption/HostedReferenceInCustomCode`. */
  collector: DiagnosticCollector;
}
