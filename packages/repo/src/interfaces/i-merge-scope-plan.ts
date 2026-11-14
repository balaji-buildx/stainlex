import type { IMergeInsertions } from './i-merge-insertions.js';

/**
 * What the AST merge splices into one declaration's primary version (F37).
 */
export interface IMergeScopePlan {
  /** For each of the primary version's members, by key, the unit it becomes; empty when it is deleted. */
  readonly units: ReadonlyMap<string, string>;
  /** The units only the secondary version added, by the primary member each is placed by. */
  readonly insertions: IMergeInsertions;
}
