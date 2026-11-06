import type { IBundledSpec } from './i-bundled-spec.js';
import type { ICombineRun } from './i-combine-run.js';
import type { IKeptSubtree } from './i-kept-subtree.js';
import type { IPointerPositionIndex } from './i-pointer-position-index.js';

/**
 * One later root being added to a combine, with the two ways of locating a node: where the
 * roots before it wrote it, and where it wrote it itself.
 */
export interface IRootMerge {
  /** The root being added. */
  root: IBundledSpec;
  /** The combine it is added to. */
  run: ICombineRun;
  /** Locates a node in the roots added before this one. */
  earlier: IPointerPositionIndex;
  /** Locates a node in this root. */
  own: IPointerPositionIndex;
  /** The subtrees of this root that were kept, in the order they were added. */
  keptSubtrees: IKeptSubtree[];
}
