/**
 * Raised when a conformance driver's run command is a built binary (`ToolchainKind.builtBinary`,
 * ON-11) but the driver has no compile command to build it.
 *
 * @remarks
 * Deliberately not a `DomainException`, like `MissingTargetWriterException`: no user input and no
 * installation can cause this, so it is a wiring fault in the target's driver, reported with exit
 * `3`.
 */
export class UncompiledBinaryDriverException extends Error {
  /**
   * @param target - the driver's target.
   */
  constructor(readonly target: string) {
    super(
      `The ${target} conformance driver runs a built binary but has no compile command to build it`,
    );
    this.name = new.target.name;
  }
}
