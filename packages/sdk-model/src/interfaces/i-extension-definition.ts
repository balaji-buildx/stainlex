import type { ExtensionPlacement } from '../enums/extension-placement.enum.js';
import type { ExtensionShape } from '../enums/extension-shape.enum.js';

/**
 * One row of F8's extension catalogue.
 */
export interface IExtensionDefinition {
  /** The extension's key, for example `x-stainless-model`. */
  name: string;
  /** Where the extension is documented to sit. A node with none of these misplaces it. */
  placements: readonly ExtensionPlacement[];
  /** The feature that acts on the extension, for example `F7`. */
  owner: string;
  /**
   * The JSON kind the value must have, or `null` when the owner has its own diagnostic code for a
   * malformed value and checks it when it honours the extension.
   */
  shape: ExtensionShape | null;
}
