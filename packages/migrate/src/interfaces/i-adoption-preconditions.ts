import type { AdoptionRepositoryUnsafeException } from '../exceptions/adoption-repository-unsafe.exception.js';

/**
 * The preconditions step's result (repo adoption §2): what it could not check itself.
 */
export interface IAdoptionPreconditions {
  /**
   * What precondition 4 found wrong with the repository (a dirty tree, an integrated branch behind
   * or diverged from the mirror), or `null`. Returned so the findings of 1 and 2 are reported first;
   * the caller throws it (exit 2).
   */
  refusal: AdoptionRepositoryUnsafeException | null;
  /** Steps the user must verify by hand, worded as the runbook words them; never claimed done. */
  manualSteps: readonly string[];
}
