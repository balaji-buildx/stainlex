import type { IJsonObject } from '@stainlex/config';

import type { IPointerOrigin } from './i-pointer-origin.js';
import type { IPointerPositionIndex } from './i-pointer-position-index.js';
import type { ISpecSourceFile } from './i-spec-source-file.js';

/**
 * A root spec with every relative `$ref` it reaches bundled in: one document, and the way back from
 * each of its nodes to the file it was read from.
 */
export interface IBundledSpec {
  /** The bundled document, before validation and normalisation. */
  data: IJsonObject;
  /** Where each subtree of `data` came from. The root's origin has the empty prefix. */
  origins: readonly IPointerOrigin[];
  /** Every file read, in load order: the root, then first-reference order, depth first. */
  sourceFiles: readonly ISpecSourceFile[];
  /**
   * Each file's own position index, keyed by the `file` an origin names, so a position is looked
   * up in the index built when the file was parsed rather than by parsing it again.
   */
  positionsByFile: ReadonlyMap<string, IPointerPositionIndex>;
}
