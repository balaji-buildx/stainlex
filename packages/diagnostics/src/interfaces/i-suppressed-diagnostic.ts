import type { IDiagnostic } from './i-diagnostic.js';
import type { ISuppressionRule } from './i-suppression-rule.js';

/**
 * A diagnostic that `diagnostics.ignored` removed, with the rule that did, so a front end can list
 * what was accepted and why (F41: an acknowledged break appears with its reason).
 */
export interface ISuppressedDiagnostic {
  /** The diagnostic as the run raised it. */
  diagnostic: IDiagnostic;
  /**
   * The rule that matched it: the first of the rules that match, in the order they were given, so a
   * diagnostic two rules match has one deterministic reason.
   */
  rule: ISuppressionRule;
}
