import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a release-managed file cannot be read as the shape stainlex supports: JSON that does
 * not parse, a field of the wrong type, a missing required field, or a `.yml` extra file whose root
 * `version` key stainlex does not rewrite.
 *
 * @remarks
 * Exit `2`, invalid usage: the file came from the user's repository. Nothing is written.
 */
export class ReleaseFileInvalidException extends DomainException {
  readonly code = 'releaseFileInvalid';

  readonly exitCode = 2;

  /**
   * @param file - the file's path as the caller gave it.
   * @param reason - what is wrong, worded for the user and ending without a full stop.
   */
  constructor(
    readonly file: string,
    reason: string,
  ) {
    super(`Cannot read '${file}': ${reason}.`);
  }
}
