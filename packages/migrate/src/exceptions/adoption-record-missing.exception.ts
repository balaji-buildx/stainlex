import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex adopt --resume` or `--rollback` finds no adoption to act on: no scratch
 * clone under `.stainlex/adopt/<repo-name>/`, or one whose run never committed G1.
 *
 * @remarks
 * Exit `2`, invalid usage (F42). Nothing is read from the forge and nothing is pushed. A resume
 * needs the same scratch clone and its recorded commits (task 626 note, item 5), so it is run from
 * where the adoption ran (stainlex's own choice, UNCONFIRMED).
 */
export class AdoptionRecordMissingException extends DomainException {
  readonly code = 'adoptionRecordMissing';

  readonly exitCode = 2;

  /**
   * @param clonePath - where the scratch clone was looked for.
   * @param reason - what is missing.
   */
  constructor(
    readonly clonePath: string,
    readonly reason: string,
  ) {
    super(
      `Cannot resume or roll back the adoption at ${clonePath}: ${reason}. Run stainlex adopt from the directory the adoption ran in, or run the adoption first.`,
    );
  }
}
