import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';
import { FailOnThreshold } from '../enums/fail-on-threshold.enum.js';

/**
 * The severity each `--fail-on` threshold stands for, so the policy can compare ranks.
 *
 * @remarks
 * `never` has no entry because it is not a severity: it switches failing off. Keying the record by
 * every other threshold makes the compiler reject a threshold added without a severity.
 */
export const failOnThresholdSeverity: Readonly<
  Record<Exclude<FailOnThreshold, FailOnThreshold.never>, DiagnosticSeverity>
> = {
  [FailOnThreshold.note]: DiagnosticSeverity.note,
  [FailOnThreshold.warning]: DiagnosticSeverity.warning,
  [FailOnThreshold.error]: DiagnosticSeverity.error,
  [FailOnThreshold.fatal]: DiagnosticSeverity.fatal,
};
