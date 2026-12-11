import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a `call` step cannot become a request: an argument the operation does not take, a missing path
 * parameter, or a body or credential the monitor cannot send (appendix A.2, F11).
 *
 * @remarks
 * Exit `1`, a finding about the user's check file, reported as `Monitor/CheckFileInvalid`.
 */
export class CallStepInvalidException extends DomainException {
  readonly code = 'Monitor/CheckFileInvalid';

  readonly exitCode = 1;

  /**
   * @param call - the operation as written.
   * @param reason - what stops the request.
   */
  constructor(
    readonly call: string,
    reason: string,
  ) {
    super(`The call ${call} cannot be sent: ${reason}.`);
  }
}
