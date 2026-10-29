/**
 * Raised when a check command cannot be run because stainlex itself is missing something: no writer
 * is registered for the target, or the command's package is not installed with stainlex.
 *
 * @remarks
 * Deliberately not a `DomainException`: no user input can cause this. A target's check commands are
 * declared by its own writer, so reaching it is a wiring or installation fault in stainlex, an
 * internal fault the CLI reports with exit `3`, never a finding about the user's SDK.
 */
export class CheckCommandUnavailableException extends Error {
  /**
   * @param target - the target whose check command was requested.
   * @param reason - what is missing, already resolved.
   */
  constructor(
    readonly target: string,
    reason: string,
  ) {
    super(`Cannot run a check command for the ${target} target: ${reason}`);
    this.name = new.target.name;
  }
}
