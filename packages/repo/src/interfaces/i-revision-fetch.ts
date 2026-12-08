/**
 * One revision of another repository to copy into a scratch clone under a ref of its own.
 */
export interface IRevisionFetch {
  /** The repository the revision is read from: its directory, as the user gave it. It is never written. */
  readonly sourcePath: string;
  /** The revision to copy, such as `HEAD`. */
  readonly revision: string;
  /** The full ref it is stored under in the scratch clone, such as `refs/stainlex/config-repository`. */
  readonly ref: string;
}
