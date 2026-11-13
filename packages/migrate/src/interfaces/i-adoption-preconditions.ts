/**
 * The preconditions step's result (repo adoption §2): what it could not check itself.
 */
export interface IAdoptionPreconditions {
  /** Steps the user must verify by hand, worded as the runbook words them; never claimed done. */
  manualSteps: readonly string[];
}
