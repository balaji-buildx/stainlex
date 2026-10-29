/**
 * A deliberate failure that ended the run, as `--format json` prints it.
 */
export interface IJsonReportError {
  /** The exception's stable code, for example `missingOutputPath`. */
  code: string;
  /** What went wrong and how to fix it. */
  message: string;
  /** The exit code it causes. */
  exitCode: number;
}
