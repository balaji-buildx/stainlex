/** What one regeneration of an SDK clone did: the generated commit and the integration (task 570). */
export interface IF37Regeneration {
  /** The commit made on `generated`, or `null` when the build changed nothing. */
  readonly committedGenerated: string | null;
  /** Whether the integration finished without a custom-code Fatal. */
  readonly isIntegrated: boolean;
  /** The codes of every diagnostic the commit and the integration raised, in order. */
  readonly codes: readonly string[];
}
