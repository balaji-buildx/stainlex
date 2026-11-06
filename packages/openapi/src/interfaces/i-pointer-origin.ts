/**
 * Where a subtree of the bundled document came from: every pointer under `pointerPrefix` maps to
 * the same pointer under `sourcePointer` in `file`.
 *
 * @remarks
 * The bundler adds one for the root and one for each placement of another file's node, so a
 * finding on a node that came from `schemas/card.yaml` points at that file and its line (F1).
 */
export interface IPointerOrigin {
  /** The RFC 6901 pointer, in the bundled document, of the subtree's root. */
  pointerPrefix: string;
  /** The file the subtree was read from, `/`-separated, as every location names it. */
  file: string;
  /** The RFC 6901 pointer of the same node in that file. */
  sourcePointer: string;
}
