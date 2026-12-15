/**
 * One regular file in a pinned source's tarball.
 */
export interface IArchiveEntry {
  /** Its path in the source repository, which is also its path below the source's cache directory. */
  path: string;
  /** Its bytes. */
  bytes: Uint8Array;
}
