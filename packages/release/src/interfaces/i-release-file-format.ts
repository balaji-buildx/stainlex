/**
 * How a release-managed JSON file is laid out on disk, so a rewrite leaves every byte it does not
 * change as it was (P3).
 *
 * @remarks
 * Observed in the pinned Stainless SDKs: two-space indentation, keys in the order the file gave,
 * and a trailing newline in some repos but not others (`knock-go` and `isaacus-typescript` have
 * one, `hypeman-go` has none), so it is read from each file rather than assumed.
 */
export interface IReleaseFileFormat {
  /** The whitespace of one indentation level; empty for a file on a single line. */
  readonly indent: string;
  /** Whether the file ends with a line feed. */
  readonly trailingNewline: boolean;
}
