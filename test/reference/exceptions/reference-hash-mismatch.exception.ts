/**
 * A downloaded reference file does not have its pinned hash (SHA-256, or MD5 for a pinned config), so it is refused and never cached.
 */
export class ReferenceHashMismatchException extends Error {
  /**
   * @param url - where the file was downloaded from.
   * @param expectedHash - the pinned hash.
   * @param actualHash - the hash of the bytes that arrived, after gzip decoding.
   * @param algorithm - the hash's algorithm.
   */
  constructor(url: string, expectedHash: string, actualHash: string, algorithm = 'SHA-256') {
    super(`Refused ${url}: its ${algorithm} is ${actualHash}, not the pinned ${expectedHash}.`);
    this.name = 'ReferenceHashMismatchException';
  }
}
