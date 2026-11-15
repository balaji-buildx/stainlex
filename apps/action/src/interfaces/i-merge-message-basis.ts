/**
 * What a `merge` run's computed commit messages are made from (M6 task 590).
 */
export interface IMergeMessageBasis {
  /** The merge commit; the SDK-model diff runs from its first parent to the checkout. */
  mergeCommit: string;
  /** Whether each target gets its own computed message (`multiple_commit_messages`), or all share one. */
  isPerTarget: boolean;
}
