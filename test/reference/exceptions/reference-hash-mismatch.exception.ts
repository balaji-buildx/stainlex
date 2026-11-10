/**
 * A downloaded reference file does not have its pinned SHA-256, so it is refused and never cached.
 */
export class ReferenceHashMismatchException extends Error {
  /**
   * @param url - where the file was downloaded from.
   * @param expectedSha256 - the pinned SHA-256.
   * @param actualSha256 - the SHA-256 of the bytes that arrived, after gzip decoding.
   */
  constructor(url: string, expectedSha256: string, actualSha256: string) {
    super(`Refused ${url}: its SHA-256 is ${actualSha256}, not the pinned ${expectedSha256}.`);
    this.name = 'ReferenceHashMismatchException';
  }
}
