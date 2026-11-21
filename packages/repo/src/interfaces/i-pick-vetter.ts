/**
 * Vets a cherry-pick before it lands (F37 post-merge vetting): a pick git merged, or the AST merge
 * settled, can still leave custom code that no longer compiles.
 */
export interface IPickVetter {
  /**
   * Tells whether a pick may land.
   *
   * @param pickedCommit - the pick, committed but not yet on the branch; its first parent is the
   *   branch's tip.
   * @returns `null` when it may land; otherwise the files the type check flagged, for the review
   *   (empty when the check named none, and then the review lists every path the pick changed).
   */
  vet(pickedCommit: string): Promise<readonly string[] | null>;
}
