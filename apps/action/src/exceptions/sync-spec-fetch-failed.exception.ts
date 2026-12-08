import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the sync mode cannot read the spec at its URL: the request failed, the server did not
 * answer with a success status, or the body is not UTF-8 text.
 *
 * @remarks
 * Exit `1`: the run ran and failed, and a later scheduled run may find the server back.
 */
export class SyncSpecFetchFailedException extends DomainException {
  readonly code = 'syncSpecFetchFailed';

  readonly exitCode = 1;

  /**
   * @param specUrl - the URL that was fetched.
   * @param reason - what went wrong.
   */
  constructor(
    readonly specUrl: string,
    readonly reason: string,
  ) {
    super(`The spec at ${specUrl} could not be read: ${reason}.`, [specUrl]);
  }
}
