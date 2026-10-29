import type { ISourcePosition } from './i-source-position.js';

/**
 * A mapping key that appears more than once in the same mapping.
 */
export interface IDuplicateKey {
  /** The path to the repeated key: one string per mapping key or sequence index. */
  segments: readonly string[];
  /** Where the repeated (second or later) occurrence starts. */
  position: ISourcePosition;
}
