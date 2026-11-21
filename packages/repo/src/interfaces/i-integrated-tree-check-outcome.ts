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
}
