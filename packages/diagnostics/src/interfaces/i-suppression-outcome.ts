import type { IDiagnostic } from './i-diagnostic.js';
import type { ISuppressedDiagnostic } from './i-suppressed-diagnostic.js';

/**
 * What applying the `diagnostics.ignored` rules to a run's diagnostics left and removed.
 */
export interface ISuppressionOutcome {
  /** The kept diagnostics and the stale-rule notes, in output order. */
  diagnostics: IDiagnostic[];
  /** The removed diagnostics, each with the rule that matched it, in the order they were given. A Fatal is never here. */
  suppressed: ISuppressedDiagnostic[];
}
