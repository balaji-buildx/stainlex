/**
 * How a type check over a merged tree ended (F37 post-merge vetting).
 */
export interface IIntegratedTreeCheckOutcome {
  /** Whether the check passed. */
  readonly isPassed: boolean;
  /** The command that ran, as a user would type it, for the diagnostic. */
  readonly command: string;
  /** The head and tail of what the check printed, LF only; empty when it printed nothing. */
  readonly outputExcerpt: string;
  /**
   * The tree's files the check's output names, repo-relative with `/`, sorted and each once: where
   * the errors are, read from everything the check printed, not only the excerpt.
   */
  readonly flaggedPaths: readonly string[];
}
