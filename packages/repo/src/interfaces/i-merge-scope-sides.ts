import type { IMergeNode } from './i-merge-node.js';

/**
 * One declaration (or the whole file) in its three versions, as the AST merge settles it (F37).
 */
export interface IMergeScopeSides {
  /** The version on the previous generated commit. */
  readonly base: IMergeNode;
  /** The version whose text outside the members the result keeps: the skeleton it is spliced into. */
  readonly primary: IMergeNode;
  /** The other changed version, whose settled changes are spliced into the primary one. */
  readonly secondary: IMergeNode;
}
