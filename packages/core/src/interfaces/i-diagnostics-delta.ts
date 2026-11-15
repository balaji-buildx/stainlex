import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * The diagnostics a pull request introduced and fixed: the head build's findings against the base
 * build's (F40 "diagnostics introduced or fixed by the PR").
 */
export interface IDiagnosticsDelta {
  /** Findings of the head build that the base build did not have, in the head's order. */
  introduced: readonly IDiagnostic[];
  /** Findings of the base build that the head build no longer has, in the base's order. */
  fixed: readonly IDiagnostic[];
}
