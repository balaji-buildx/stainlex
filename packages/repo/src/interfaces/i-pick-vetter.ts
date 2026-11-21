/**
 * Vets a cherry-pick before it lands (F37 post-merge vetting): a pick git merged, or the AST merge
 * settled, can still leave custom code that no longer compiles.
 */
export interface IPickVetter {
  /**
   * Tells whether a pick may land.
   *
   * @param pickedCommit - the pick, committed but not yet on the branch.
   * @returns `false` to send the pick to the conflict review instead of landing it.
   */
  vet(pickedCommit: string): Promise<boolean>;
}
