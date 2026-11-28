/** How one run of a sub-action of the released action ended (F40 acceptance, M6 task 596). */
export interface IF40ActionRun {
  /** Its exit code, or `null` when a signal ended it. */
  readonly exitCode: number | null;
  /** What it printed on standard output: its diagnostics as JSON. */
  readonly stdout: string;
  /** What it printed on standard error. */
  readonly stderr: string;
}
