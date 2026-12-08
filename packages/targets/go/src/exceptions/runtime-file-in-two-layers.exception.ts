/**
 * Raised when two runtime layers (`runtime/common/` and a surface's `runtime/v2/`) ship a file at
 * the same path.
 *
 * @remarks
 * Deliberately not a `DomainException`: no spec or config can cause it, only the runtime tree
 * itself, so it is a fault in stainlex (exit `3`). A file lives in exactly one layer, so the SDK
 * never gets one copy where it should have had the other.
 */
export class RuntimeFileInTwoLayersException extends Error {
  /**
   * @param path - the file's path from the SDK's root.
   */
  constructor(readonly path: string) {
    super(`The Go runtime file '${path}' is shipped by two runtime layers`);
    this.name = new.target.name;
  }
}
