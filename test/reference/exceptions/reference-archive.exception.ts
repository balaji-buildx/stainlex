/**
 * A pinned source's tarball cannot be written or read: a pinned file is not cached, a path does not fit a ustar
 * header, or a downloaded tarball is truncated, malformed or names a path outside its source.
 */
export class ReferenceArchiveException extends Error {
  /**
   * @param message - what is wrong, naming the source or the entry.
   */
  constructor(message: string) {
    super(message);
    this.name = 'ReferenceArchiveException';
  }
}
