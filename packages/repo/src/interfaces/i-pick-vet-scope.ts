/**
 * The pick a vetter judges (F37 post-merge vetting): where it is made, onto which branch, and the
 * generated commit it carries.
 */
export interface IPickVetScope {
  /** The SDK repository's working directory. */
  readonly repositoryPath: string;
  /** The integrated branch the pick would land on, by name. */
  readonly integratedBranch: string;
  /** The generated commit being picked, as a full hash. */
  readonly generatedCommit: string;
}
