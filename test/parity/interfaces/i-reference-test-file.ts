/**
 * One pinned file of the reference SDK's repository, read from the cache for the compile case.
 */
export interface IReferenceTestFile {
  /** Its repository path, which is also its path below the compile's test directory. */
  path: string;
  /** Its bytes, already checked against the pinned SHA-256. */
  bytes: Buffer;
}
