import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a merged release PR cannot be published as a release: the request is not merged, its
 * title does not carry a version by `pull-request-title-pattern`, or `CHANGELOG.md` has no section
 * for that version.
 *
 * @remarks
 * Exit `2`, invalid usage: the input came from the repository the user controls. Nothing is tagged
 * or released.
 */
export class ReleasePublicationInvalidException extends DomainException {
  readonly code = 'releasePublicationInvalid';

  readonly exitCode = 2;

  /**
   * @param requestName - the release PR, named for the user, such as its title.
   * @param reason - what is wrong, worded for the user and ending without a full stop.
   */
  constructor(
    readonly requestName: string,
    reason: string,
  ) {
    super(`Cannot publish the release for '${requestName}': ${reason}.`);
  }
}
