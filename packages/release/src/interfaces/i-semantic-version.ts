/** A version read from a manifest: `X.Y.Z`, or `X.Y.Z-word.N` for a pre-release. */
export interface ISemanticVersion {
  /** The major number. */
  readonly major: number;
  /** The minor number. */
  readonly minor: number;
  /** The patch number. */
  readonly patch: number;
  /** The pre-release word (`alpha`, `beta`), or `null` for a stable version. */
  readonly prereleaseWord: string | null;
  /** The number after the pre-release word, or `null` for a stable version. */
  readonly prereleaseNumber: number | null;
}
