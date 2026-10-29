import type { ISourcePosition } from './i-source-position.js';

/**
 * One mapping key or one sequence item of a parsed document, in source order.
 */
export interface ISourceEntry {
  /** The path to the node: one string per mapping key or sequence index (`'0'`, `'1'`…). */
  segments: readonly string[];
  /** `true` when the last segment is a sequence index rather than a mapping key. */
  isSequenceItem: boolean;
  /** Where the key starts, or where the item starts for a sequence item. */
  position: ISourcePosition;
}
