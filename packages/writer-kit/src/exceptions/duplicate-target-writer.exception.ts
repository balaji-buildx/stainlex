/**
 * Raised when two target writers are registered for the same target.
 *
 * @remarks
 * Deliberately not a `DomainException`: no user input can cause this. It is a mistake in how
 * stainlex is wired, so it is an internal fault and the CLI exits `3`, never `1`.
 */
export class DuplicateTargetWriterException extends Error {
  /**
   * @param target - the target that has more than one writer.
   */
  constructor(readonly target: string) {
    super(`More than one target writer is registered for '${target}'`);
    this.name = new.target.name;
  }
}
