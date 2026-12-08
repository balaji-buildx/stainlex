/**
 * What a caller asks a forge to create: a release at a tag.
 */
export interface IReleaseDraft {
  /** The tag the release is made at, such as `v1.2.3`. */
  readonly tag: string;
  /** The release's title. */
  readonly name: string;
  /** The release notes, in Markdown. */
  readonly body: string;
  /** Whether the release is marked as a prerelease. */
  readonly prerelease: boolean;
}
