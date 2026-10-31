import type { IConfigLocation, ISpecLocation } from '@stainlex/diagnostics';

/**
 * Where every node of a loaded spec sits, addressed by JSON pointer.
 *
 * @remarks
 * A pointer is RFC 6901 without the leading `#`: `/paths/~1accounts/get`, with `~` written `~0`
 * and `/` written `~1`. The empty pointer is the document root.
 */
export interface IPointerPositionIndex {
  /**
   * Looks up a node.
   *
   * @param jsonPointer - the RFC 6901 pointer to the node.
   * @returns where the node's key (or sequence item) starts, in the file the node was read from,
   *   or `null` when the spec has no such node.
   */
  positionOf(jsonPointer: string): ISpecLocation | null;
  /**
   * Looks up the config entry that wrote a node.
   *
   * @param jsonPointer - the RFC 6901 pointer to the node.
   * @returns the location of the transform that wrote the node, or `null` when no transform
   *   did. Always `null` until OpenAPI transforms are applied (F5).
   */
  configOriginOf(jsonPointer: string): IConfigLocation | null;
}
