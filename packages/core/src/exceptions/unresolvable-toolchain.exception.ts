import type { ToolchainKind } from '@stainlex/writer-kit';

/**
 * Raised when `IToolchain` is asked for the executable of a kind that names none: a `builtBinary`
 * command is itself the program to run (ON-11), so its caller runs the command directly.
 *
 * @remarks
 * Deliberately not a `DomainException`, like `MissingTargetWriterException`: no user input and no
 * installation can cause this, so it is a wiring fault in stainlex, reported with exit `3`.
 */
export class UnresolvableToolchainException extends Error {
  /**
   * @param kind - the toolchain kind that was asked for.
   */
  constructor(readonly kind: ToolchainKind) {
    super(`The ${kind} toolchain names no executable to resolve: its command is run directly`);
    this.name = new.target.name;
  }
}
