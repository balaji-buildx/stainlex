/**
 * How the custom-code invariant ended.
 */
export interface ICustomCodeInvariantOutcome {
  /** Whether the custom code is the same before and after the integration. */
  readonly isHeld: boolean;
  /** The paths whose custom hunks changed and were not resolved, sorted; empty when it held. */
  readonly changedPaths: readonly string[];
  /** The resolved paths whose hunks did differ, sorted: listed, and exempt from the check. */
  readonly exemptPaths: readonly string[];
}
