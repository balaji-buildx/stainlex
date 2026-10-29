import type { IDiagnostic } from '../interfaces/i-diagnostic.js';
import { DomainException } from './domain.exception.js';

/**
 * Raised by a pipeline stage that has just recorded a fatal diagnostic, to stop the run.
 *
 * It carries that diagnostic so the CLI can render it and exit `1`, rather than reporting a
 * thrown error with no finding behind it.
 *
 * @remarks
 * A fatal diagnostic is the only reason to throw this. Every other finding is added to the
 * collector and the run continues, because a user wants all of a stage's findings in one pass
 * (F4 "collect, don't stop").
 */
export class PipelineStoppedException extends DomainException {
  readonly code = 'pipelineStopped';

  readonly exitCode = 1;

  /**
   * @param diagnostic - the fatal diagnostic that stopped the run.
   */
  constructor(readonly diagnostic: IDiagnostic) {
    super(`The run stopped on ${diagnostic.code}: ${diagnostic.message}`);
  }
}
