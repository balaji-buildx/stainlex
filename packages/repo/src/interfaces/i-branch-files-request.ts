import type { IOutputFile } from '@stainlex/writer-kit';

import type { IGitCommitMessage } from './i-git-commit-message.js';

/**
 * What a caller asks to land on a head branch: a source branch's tree with some files replaced,
 * committed on top of the head branch so the push only ever fast-forwards.
 */
export interface IBranchFilesRequest {
  /** The clone's working directory. */
  readonly repositoryPath: string;
  /**
   * The commit whose tree the commit starts from, such as `next`'s tip as the caller read it. Pinned
   * by the caller, so the files land on exactly the tree it planned from.
   */
  readonly sourceCommit: string;
  /** The branch that receives the commit. It is the only ref the request writes. */
  readonly headBranch: string;
  /** The files to write over the source tree, each by its repository-relative POSIX path. */
  readonly files: readonly IOutputFile[];
  /** The commit message. */
  readonly message: IGitCommitMessage;
}
