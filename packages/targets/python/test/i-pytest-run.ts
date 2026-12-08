/** One pytest run of a generated suite (`runGeneratedPytest`). */
export interface IPytestRun {
  /** pytest's exit code; `null` when it was killed. */
  code: number | null;
  /** Its stdout, then its stderr. */
  report: string;
}
