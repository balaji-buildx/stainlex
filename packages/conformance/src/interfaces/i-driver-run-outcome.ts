/**
 * How one driver run ended (unconfirmed name).
 */
export interface IDriverRunOutcome {
  /** The report file's text, or `null` when the driver wrote none. Not yet validated. */
  reportText: string | null;
  /** The driver's exit code, or `null` when it was killed or never started. */
  exitCode: number | null;
  /** Whether it ran past its time limit and was killed. */
  isTimedOut: boolean;
  /** The end of what the driver printed, quoted in a failure that has no report to explain it. */
  outputExcerpt: string;
}
