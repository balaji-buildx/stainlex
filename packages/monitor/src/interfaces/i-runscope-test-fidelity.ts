/**
 * How faithfully one Runscope test converted (F48, appendix D.2, appendix F.1 step 6).
 */
export interface IRunscopeTestFidelity {
  /** The test's name. */
  test: string;
  /** Its steps. */
  steps: number;
  /** Steps whose every item converted exactly. */
  unchanged: number;
  /** Steps converted with changes. */
  withChanges: number;
  /** Steps that need the user's attention. */
  manual: number;
}
