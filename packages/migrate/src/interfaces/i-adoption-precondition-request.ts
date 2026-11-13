import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `AdoptionPreconditionService` checks.
 */
export interface IAdoptionPreconditionRequest {
  /** The scratch clone every ref is read in: it holds the user's refs verbatim. */
  repositoryPath: string;
  /**
   * The user's repository as given, a clone or a bare mirror: read in place only for precondition
   * 4's clean-tree check (a scratch clone is always clean), and named in a refusal. Never written.
   */
  sourcePath: string;
  /** The layout step's result, which names the refs to check. */
  layout: IAdoptionLayout;
  /** The time Stainless was frozen (`--frozen-at`): a bot commit authored after it is a finding. */
  frozenAt: Date;
  /** Receives the findings. */
  collector: DiagnosticCollector;
}
