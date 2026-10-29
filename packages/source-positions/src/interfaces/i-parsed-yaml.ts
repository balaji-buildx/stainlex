import type { IDuplicateKey } from './i-duplicate-key.js';
import type { ISourceEntry } from './i-source-entry.js';
import type { ISourcePosition } from './i-source-position.js';

/**
 * A YAML (or JSON) document parsed once, with the source position of every node it contains.
 */
export interface IParsedYaml {
  /**
   * The document as plain data: mappings are objects, sequences are arrays. `null` for an empty
   * document or one holding only comments.
   *
   * @remarks
   * `unknown` on purpose: nothing about the shape is known until the consumer validates it against
   * its own JSON Schema.
   */
  data: unknown;
  /**
   * Looks up where a node starts.
   *
   * @param segments - one string per mapping key or sequence index, from the root.
   * @returns the node's position, or `null` when the document has no such node.
   */
  positionOf(segments: readonly string[]): ISourcePosition | null;
  /** Every mapping key that repeats within its mapping, in source order. */
  duplicateKeys: readonly IDuplicateKey[];
  /**
   * Every mapping key and sequence item, depth first in source order.
   *
   * @remarks
   * Enumerated from the YAML nodes rather than from `data`, because JavaScript objects move
   * integer-like keys (`200:`) to the front and would lose the order the user wrote.
   */
  entries: readonly ISourceEntry[];
}
