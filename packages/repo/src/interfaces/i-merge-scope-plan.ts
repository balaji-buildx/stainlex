/**
 * What the AST merge splices into one declaration's primary version (F37).
 */
export interface IMergeScopePlan {
  /** For each of the primary version's members, by key, the unit it becomes; empty when it is deleted. */
  readonly units: ReadonlyMap<string, string>;
  /**
   * The units only the secondary version added, keyed by the primary member they follow, in the
   * secondary version's order; the empty key holds those that go before the first member.
   */
  readonly insertions: ReadonlyMap<string, readonly string[]>;
}
