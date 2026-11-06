import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a check command cannot be run because stainlex is missing something: no writer is
 * registered for the target, or the command's toolchain (`tsc`, Jest) is not installed with
 * stainlex.
 *
 * @remarks
 * Exit `1`, as `MockServerStartException` is for a missing Prism (ruling F-1): a toolchain missing from
 * the installation is a failed step the user can act on (reinstall stainlex), not a bug in stainlex's
 * code, so it is not reported as an internal fault (`3`). It is never a finding about the user's SDK
 * either, so it is an error, not a diagnostic.
 */
export class CheckCommandUnavailableException extends DomainException {
  readonly code = 'checkCommandUnavailable';

  readonly exitCode = 1;

  /**
   * @param target - the target whose check command was requested.
   * @param reason - what is missing, already resolved.
   */
  constructor(
    readonly target: string,
    reason: string,
  ) {
    super(`Cannot run a check command for the ${target} target: ${reason}`);
  }
}
