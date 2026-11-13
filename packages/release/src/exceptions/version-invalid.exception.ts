import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the manifest's current version is not one the version rules can advance: not `X.Y.Z`
 * or `X.Y.Z-word.N`, or a pre-release under the `default` versioning.
 *
 * @remarks
 * Exit `2`, invalid usage: the version came from `.release-please-manifest.json` or the config the
 * user supplied. Nothing is tagged or written.
 */
export class VersionInvalidException extends DomainException {
  readonly code = 'versionInvalid';

  readonly exitCode = 2;

  /**
   * @param version - the version as the manifest gave it.
   * @param reason - what is wrong, worded for the user and ending without a full stop.
   */
  constructor(
    readonly version: string,
    reason: string,
  ) {
    super(`Cannot advance the version '${version}': ${reason}.`);
  }
}
