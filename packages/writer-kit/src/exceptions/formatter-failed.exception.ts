/**
 * Raised when a formatter cannot format a file a target writer generated, such as Python source
 * ruff cannot parse.
 *
 * @remarks
 * Deliberately not a `DomainException`: the file is stainlex's own output, so a formatter that
 * refuses it means stainlex wrote invalid code, a fault in stainlex (exit `3`), never a problem with
 * the user's input. It names the file, so the fault can be traced to the writer that produced it.
 */
export class FormatterFailedException extends Error {
  /**
   * @param path - the output path of the file that could not be formatted.
   * @param reason - what the formatter reported.
   */
  constructor(
    readonly path: string,
    reason: string,
  ) {
    super(`Could not format ${path}: ${reason}`);
    this.name = new.target.name;
  }
}
