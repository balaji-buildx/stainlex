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
  /**
   * The errors a merged tree printed beyond its failing parent's that may follow from those
   * unresolved modules (G2 round 2): a checker whose unresolved imports cascade, and the generated
   * tree alone prints them too. Each once, raised in the same note.
   */
  readonly followOnErrors: Set<string>;
  /**
   * The check's command, as the last unvetted pick or failing parent's comparison ran it, for the
   * Warnings and the note; empty until one ran.
   */
  command: string;
}
