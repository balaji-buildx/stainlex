import type { IPointerPositionIndex } from './i-pointer-position-index.js';

/**
 * A spec file parsed as YAML or JSON but not yet judged: plain data and where each node sits.
 */
export interface IParsedSpec {
  /**
   * The parsed document as plain data.
   *
   * @remarks
   * `unknown` on purpose: nothing about the shape is known until Ajv narrows it against the
   * OpenAPI schema.
   */
  data: unknown;
  /** The source position of every node, addressed by JSON pointer. */
  positions: IPointerPositionIndex;
  /**
   * Each mapping's keys in the order the file writes them, by the mapping's JSON pointer.
   *
   * @remarks
   * `data` cannot say this: JavaScript lists integer-like keys such as `'200'` first. A stage
   * whose output depends on visiting order (the bundler's load order, and so the spec hash) reads
   * it from here.
   */
  keyOrder: ReadonlyMap<string, readonly string[]>;
}
