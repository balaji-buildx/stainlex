import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex adopt` cannot make its scratch clone: the directory already exists, from an
 * earlier run whose output it is, or it would lie inside the repository being adopted or the config
 * repository, where it would change that repository's status.
 *
 * @remarks
 * Exit `2`, invalid usage (F42): the user deletes the old scratch clone (the rollback before
 * `--push`), or runs stainlex from outside the repository, and runs again. Nothing was written.
 */
export class AdoptionWorkspaceUnavailableException extends DomainException {
  readonly code = 'adoptionWorkspaceUnavailable';

  readonly exitCode = 2;

  /**
   * @param clonePath - the scratch clone's directory.
   * @param reason - what is wrong, worded for the user and ending without a full stop.
   */
  constructor(
    readonly clonePath: string,
    reason: string,
  ) {
    super(`Cannot make the adopt scratch clone at ${clonePath}: ${reason}.`, [clonePath]);
  }
}
