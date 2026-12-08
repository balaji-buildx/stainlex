/** A version read from a manifest: `X.Y.Z`, with an optional `-preRelease` and `+build` part. */
export interface ISemanticVersion {
  /** The major number. */
  readonly major: number;
  /** The minor number. */
  readonly minor: number;
  /** The patch number. */
  readonly patch: number;
  /** Everything between `-` and `+` (`alpha.1`, `beta01`), or `null` for a stable version. */
  readonly preRelease: string | null;
  /** Everything after `+`, or `null` when there is none. */
  readonly build: string | null;
}
