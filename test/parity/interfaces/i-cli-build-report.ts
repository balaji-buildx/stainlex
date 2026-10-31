import type { ICliDiagnostic } from './i-cli-diagnostic.js';
import type { ICliFailure } from './i-cli-failure.js';

/**
 * The document `stainlex build --format json` prints, as far as the cases read it.
 */
export interface ICliBuildReport {
  /** Every diagnostic, in output order. */
  diagnostics: readonly ICliDiagnostic[];
  /** The targets whose checks failed. */
  failedTargets: readonly string[];
  /** The deliberate failure that stopped the run, or `null`. */
  error: ICliFailure | null;
}
