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
}
