import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a forge answers a request with an error status, or does not answer at all.
 *
 * @remarks
 * Exit `1` because it is a failed step the user can act on (a rejected branch, a token without
 * rights, a forge that is down), not a stainlex fault. The forge's own message is kept in the text.
 */
export class ForgeRequestFailedException extends DomainException {
  readonly code = 'forgeRequestFailed';

  readonly exitCode = 1;

  /**
   * @param method - the HTTP method of the request.
   * @param route - the path of the request, such as `/repos/o/r/pulls`.
   * @param status - the HTTP status the forge answered with, or `null` when it gave no answer.
   * @param reason - why it failed, as the forge or the network said it.
   */
  constructor(
    readonly method: string,
    readonly route: string,
    readonly status: number | null,
    reason: string,
  ) {
    super(
      `The forge request ${method} ${route} failed with ${status === null ? 'no response' : `status ${String(status)}`}: ${reason}`,
      [],
    );
  }
}
