/**
 * Raised when a check is asked for a target that no registered writer serves.
 *
 * @remarks
 * Deliberately not a `DomainException`: no user input and no installation can cause this. Only the
 * shipped writers' targets reach the check runner, so it is a wiring fault in stainlex, an internal
 * fault the CLI reports with exit `3`. Ruling F-1 makes a missing toolchain exit `1`
 * (`CheckCommandUnavailableException`); it does not cover this case.
 */
export class MissingTargetWriterException extends Error {
  /**
   * @param target - the target whose check was requested.
   */
  constructor(readonly target: string) {
    super(
      `Cannot run a check command for the ${target} target: no target writer is registered for it`,
    );
    this.name = new.target.name;
  }
}
