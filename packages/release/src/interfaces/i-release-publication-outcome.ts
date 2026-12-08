/** What one publication run wrote; a run that found everything in place writes nothing (F38). */
export interface IReleasePublicationOutcome {
  /** The version released. */
  readonly version: string;
  /** The tag, such as `v1.3.0`. */
  readonly tag: string;
  /** Whether this run pushed the tag. */
  readonly isTagPushed: boolean;
  /** Whether this run created the forge release; `false` when it existed or the host has no forge. */
  readonly isReleaseCreated: boolean;
  /** The names of the assets this run uploaded. */
  readonly uploadedAssetNames: readonly string[];
}
