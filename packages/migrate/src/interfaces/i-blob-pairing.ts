/**
 * One input rung 4 checks: the date-paired commit's blob at a path must be the candidate's.
 */
export interface IBlobPairing {
  /** The input's POSIX path in the config repository. */
  path: string;
  /** The candidate file's git blob id. */
  blobId: string;
  /** The flag the candidate file came from, for the message. */
  flag: string;
}
