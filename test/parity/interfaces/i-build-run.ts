import type { ICliBuildReport } from './i-cli-build-report.js';

/**
 * How one `stainlex build` run ended.
 */
export interface IBuildRun {
  /** The CLI's exit code, or `null` when it was killed or never started. */
  exitCode: number | null;
  /** The parsed report, or `null` when stdout was not one. */
  report: ICliBuildReport | null;
  /** The end of what the CLI printed, for a failure message. */
  output: string;
}
