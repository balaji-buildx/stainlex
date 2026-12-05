/**
 * One in-process run of the `stainlex` CLI in task 641's adoption repository: `adopt` or
 * `build --integrate`.
 */
export interface IAdoptionCliRun {
  /** Its exit code. */
  exitCode: number;
  /** What it printed on stdout. */
  stdout: string;
  /** What it printed on stderr. */
  stderr: string;
}
