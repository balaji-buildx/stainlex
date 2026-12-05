/**
 * The picks one queue run landed although their merged tree failed the type check, so post-merge
 * vetting raises one Warning per kind per run, not one per pick (controller ruling, 2026-11-21).
 */
export interface IPickVetLog {
  /** The generated commits whose pick landed on a tree that already failed the check. */
  readonly alreadyFailingCommits: string[];
  /** The generated commits whose pick could not be vetted (inconclusive). */
  readonly inconclusiveCommits: string[];
  /**
   * The unresolved-module errors the merged trees printed where the tree before already failed
   * (G2), each once: an environment fact, raised as one note when the queue run ends.
   */
  readonly environmentErrors: Set<string>;
  /** The check's command, as the last unvetted pick ran it, for the Warning; empty until one ran. */
  command: string;
}
