import { severityRank } from '../constants/diagnostic-catalogue.constant';
import { failOnThresholdSeverity } from '../constants/fail-on-threshold-severity.constant';
import { FailOnThreshold } from '../enums/fail-on-threshold.enum';
import type { IDiagnostic } from '../interfaces/i-diagnostic';

/**
 * Decides whether a run fails, given its diagnostics and the `--fail-on` threshold.
 */
export class FailOnPolicyService {
  /**
   * Tells whether any diagnostic is at or above the threshold.
   *
   * @param diagnostics - the run's diagnostics.
   * @param threshold - the lowest severity that fails the run, or `never`.
   * @returns `true` when at least one diagnostic is at least as severe as the threshold. Always
   *   `false` for `never`, and for an empty list.
   * @remarks
   * Pass only unsuppressed diagnostics: this policy does not know about `diagnostics.ignored`.
   */
  isFailing(diagnostics: readonly IDiagnostic[], threshold: FailOnThreshold): boolean {
    if (threshold === FailOnThreshold.never) {
      return false;
    }
    const thresholdRank = severityRank.indexOf(failOnThresholdSeverity[threshold]);
    return diagnostics.some(
      (diagnostic) => severityRank.indexOf(diagnostic.severity) <= thresholdRank,
    );
  }
}
