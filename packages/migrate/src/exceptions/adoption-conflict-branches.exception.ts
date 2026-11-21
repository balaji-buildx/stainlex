import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the repository being adopted still holds Stainless's merge-conflict branches, locally
 * or as remote-tracking copies.
 *
 * @remarks
 * Exit `2`, invalid usage (F42): the repository is not in a state adoption can integrate into, and
 * the user fixes it and runs again. Repo adoption §6 step 2 archives these branches under
 * `archive/stainless/…` and deletes them; it places that after adoption, but adoption's own
 * conflict review uses the same two names (M6), so a leftover Stainless branch would either refuse
 * the review's creation or be read as a review stainlex never opened. It is raised before G1 is
 * committed, so nothing is written.
 */
export class AdoptionConflictBranchesException extends DomainException {
  readonly code = 'adoptionConflictBranches';

  readonly exitCode = 2;

  /**
   * @param branches - the merge-conflict branch names the repository holds, sorted.
   */
  constructor(readonly branches: readonly string[]) {
    super(
      `Cannot adopt: the repository still holds Stainless's merge-conflict branches (${branches.join(', ')}), which adoption's own conflict review would reuse. Tag them under archive/stainless/ and delete them, locally and on the remote, as repo adoption §6 step 2 does, then run adopt again.`,
    );
  }
}
