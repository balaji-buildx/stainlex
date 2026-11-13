/**
 * Which config branch of a clone to build or merge, and the integrated branch it belongs to (F37
 * branch table; F40).
 */
export interface IConfigBranchRequest {
  /** The clone's working directory. */
  readonly repositoryPath: string;
  /** The target the clone holds, for example `typescript`, named on every diagnostic. */
  readonly target: string;
  /** The config branch `<B>`, by name, for example `feature-x`: the branch humans edit. */
  readonly configBranch: string;
  /** Its parent: the integrated branch (`next`, or the release branch before a first release). */
  readonly parentBranch: string;
}
