/**
 * One open object or array while a JSON text is scanned for the position of a path.
 *
 * @remarks
 * Mutable on purpose: the scan advances `segment` and `isAwaitingEntry` as tokens go by.
 */
export interface IJsonFrame {
  /** Whether the container is an array (otherwise an object). */
  readonly isArray: boolean;
  /** The container's current object key or array index: its part of the `ReleaseJsonPath`. */
  segment: string | number;
  /** Whether the next token starts an entry: a key in an object, an element in an array. */
  isAwaitingEntry: boolean;
}
