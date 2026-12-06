import type { IBuildRequest, ITargetOutputPath } from '@stainlex/core';

/**
 * What a computed commit message is made from (F38; task 574's `CommitMessageService`): the SDK-model
 * diff between a base revision and the checkout, for the targets a `build --integrate` is about to
 * commit. The `build` and `merge` modes both compute it.
 */
export interface IComputedCommitMessageBasis {
  /** The run's build request, which the diff shares. */
  request: IBuildRequest;
  /** The built targets, each with its clone, which is its own SDK repository for the compile check. */
  targets: readonly ITargetOutputPath[];
  /** The revision the diff runs from to the checkout, such as a merge commit's first parent. */
  base: string;
  /** Whether each target gets its own computed message (`multiple_commit_messages`), or all share one. */
  isPerTarget: boolean;
}
