/**
 * One third-party file `pnpm parity:fetch` downloads, pinned by its SHA-256.
 */
export interface IPinnedFile {
  /** Its path in the source repository, which is also its path below the source's cache directory. */
  path: string;
  /** The SHA-256 its bytes must have, as lower-case hex. */
  sha256: string;
}
