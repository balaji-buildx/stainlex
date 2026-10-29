import type { ISpecLocation } from '@stainlex/diagnostics';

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
   * @returns where the node's key (or sequence item) starts, or `null` when the spec has no such node.
   */
  positionOf(jsonPointer: string): ISpecLocation | null;
}
