import type { IR2Object } from './i-r2-object.js';

/**
 * One page of an R2 `list` (F48, M16 appendix §A.3, facts G9): up to 1,000 objects, in key order.
 */
export interface IR2Objects {
  /** The page's objects. */
  objects: IR2Object[];
  /** Whether more pages follow. */
  truncated: boolean;
  /** Reads the next page when `truncated`; absent otherwise. */
  cursor?: string;
}
