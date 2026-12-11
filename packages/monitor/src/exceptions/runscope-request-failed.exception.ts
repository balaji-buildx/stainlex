import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a Runscope API request gets no answer, an error status, or a body that is not the expected shape
 * (diagnostic `Monitor/RunscopeRequestFailed`, UNCONFIRMED until appendix §E lists it).
 *
 * @remarks
 * Exit `1`: the user can act on it (a wrong token, a wrong bucket key, a wrong `--api-url`). The message names the
 * route and the reason, never the token or a response body.
 */
export class RunscopeRequestFailedException extends DomainException {
  readonly code = 'Monitor/RunscopeRequestFailed';

  readonly exitCode = 1;

  /**
   * @param route - the route below the API base URL, such as `/buckets/abc/tests`.
   * @param reason - why it failed, such as `status 401` or `the body is not a list of tests`.
   */
  constructor(
    readonly route: string,
    reason: string,
  ) {
    super(`The Runscope request GET ${route} failed: ${reason}.`, []);
  }
}
