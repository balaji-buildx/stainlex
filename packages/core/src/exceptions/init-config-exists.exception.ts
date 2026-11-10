import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `init` has nowhere to write: a config already exists and so does the file `init` writes
 * beside it.
 *
 * @remarks
 * Exit `2`, invalid usage: `init` never overwrites (F9), so the existing file is left byte for byte
 * as it was. It is also raised when the file appears between the check and the write.
 */
export class InitConfigExistsException extends DomainException {
  readonly code = 'initConfigExists';

  readonly exitCode = 2;

  /**
   * @param existingPath - the file that is in the way, absolute and POSIX.
   */
  constructor(readonly existingPath: string) {
    super(
      `${existingPath} already exists, and init never overwrites a file. Review it, or delete it and run init again.`,
      [existingPath],
    );
  }
}
