/**
 * What a run reached, which decides whether an unmatched rule is stale.
 */
export interface ISuppressionScope {
  /** Whether a rule that matched nothing is reported. `false` when the run did not complete. */
  reportsUnused: boolean;
  /** Codes whose checks did not run, so a rule for one of them is never reported as unused. */
  unreachedCodes: readonly string[];
}
