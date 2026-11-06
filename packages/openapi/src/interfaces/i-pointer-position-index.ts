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
   * @remarks
   * A node a transform wrote answers `null`, because no spec file holds it; `configOriginOf`
   * names the entry instead. A node a transform copied or moved answers the line it was copied
   * from. A pointer that no longer exists, such as one a transform removed, can still answer the
   * line it was read from, so callers ask only about nodes that exist, or walk up to one that
   * does. When the transforms came without config positions, written nodes have no config origin
   * and so are not recognised as written.
   */
  positionOf(jsonPointer: string): ISpecLocation | null;
  /**
   * Looks up the config entry that wrote a node.
   *
   * @param jsonPointer - the RFC 6901 pointer to the node.
   * @returns the location of the transform that wrote the node or the subtree around it, or
   *   `null` when no transform did (F5).
   */
  configOriginOf(jsonPointer: string): IConfigLocation | null;
}
