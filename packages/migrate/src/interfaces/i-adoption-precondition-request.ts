import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `AdoptionPreconditionService` checks.
 */
export interface IAdoptionPreconditionRequest {
  /** The repository to read: a clone or a bare mirror. Only read, never written. */
  repositoryPath: string;
  /** The layout step's result, which names the refs to check. */
  layout: IAdoptionLayout;
  /** The time Stainless was frozen (`--frozen-at`): a bot commit authored after it is a finding. */
  frozenAt: Date;
  /** Receives the findings. */
  collector: DiagnosticCollector;
}
