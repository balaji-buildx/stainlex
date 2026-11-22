/**
 * One run over the queue of generated commits: where it picks, onto what, and what it picks.
 */
export interface IQueueRun {
  /** The SDK repository's working directory. */
  readonly repositoryPath: string;
  /** The branch that receives the commits, by name. */
  readonly integratedBranch: string;
  /** The generated commit the integrated branch carries before the run: the queue's base. */
  readonly base: string;
  /** The queued generated commits, oldest first. */
  readonly commits: readonly string[];
}
