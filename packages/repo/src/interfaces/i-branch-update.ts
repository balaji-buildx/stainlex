/**
 * One local branch (or other local ref) to create, move or delete, compare-and-swapped in a ref
 * transaction: the update fails, and with it the whole transaction, when the ref is not where the
 * caller expects.
 */
export interface IBranchUpdate {
  /**
   * The local branch, by name (no `refs/heads/`); or a full ref starting `refs/`, such as the
   * recorded review baseline under `refs/stainlex/` (ON-44), which no working tree checks out.
   */
  readonly branch: string;
  /** The commit the branch must be at now, or `null` when it must not exist yet (a create; never with a `null` target). */
  readonly expectedTip: string | null;
  /** The commit it is set to, or `null` to delete it. */
  readonly target: string | null;
}
