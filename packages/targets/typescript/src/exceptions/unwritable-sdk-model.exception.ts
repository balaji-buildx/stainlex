/**
 * Raised when the SDK model holds a shape the TypeScript writer cannot write yet, such as a header
 * parameter or a security scheme other than bearer.
 *
 * @remarks
 * Thrown rather than written approximately, because an SDK that silently drops a parameter or a
 * credential is worse than no SDK (P1). Not a `DomainException`: a target may import only the SDK
 * model and writer-kit, so it is an internal fault (exit `3`) that names what is missing. The config
 * stage is where such inputs should be reported as `Config/NotYetHonoured` before a writer runs.
 */
export class UnwritableSdkModelException extends Error {
  /**
   * @param subject - what could not be written, for example `method accounts.retrieve`.
   * @param reason - what about it the writer does not support yet.
   */
  constructor(
    readonly subject: string,
    reason: string,
  ) {
    super(`The TypeScript writer cannot write ${subject} yet: ${reason}`);
    this.name = new.target.name;
  }
}
