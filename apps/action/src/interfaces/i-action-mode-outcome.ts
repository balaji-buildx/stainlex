import type { DomainException, IDiagnostic } from '@stainlex/diagnostics';

/**
 * How one run of an action mode ended.
 */
export interface IActionModeOutcome {
  /** Every finding of the run, which `fail_on` then judges. Reported even when the run failed. */
  diagnostics: readonly IDiagnostic[];
  /** The deliberate failure that stopped the run, which sets the exit code, or `null`. */
  error: DomainException | null;
}
