import type { IGitCommitMessage } from './i-git-commit-message.js';

/**
 * What spec sync asks of the repository: the spec's new text on a sync branch that sits on top of
 * the base branch.
 */
export interface ISpecBranchRequest {
  /** The clone's working directory. */
  readonly repositoryPath: string;
  /** The branch the spec pull request merges into. It is only read, never moved. */
  readonly baseBranch: string;
  /** The branch that carries the spec change. It is the only ref this request writes. */
  readonly syncBranch: string;
  /** The spec's path, relative to the repository root. */
  readonly specPath: string;
  /** The spec as fetched, as UTF-8 text. */
  readonly specText: string;
  /** The commit message. */
  readonly message: IGitCommitMessage;
}
