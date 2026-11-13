/**
 * The generated commits the integrated branch does not carry yet, and where they start.
 */
export interface IGeneratedQueue {
  /** The generated commit the integrated branch carries now: the queue's base. */
  readonly base: string;
  /** The generated commits after the base on the generated branch's first-parent chain, oldest first. */
  readonly commits: readonly string[];
}
