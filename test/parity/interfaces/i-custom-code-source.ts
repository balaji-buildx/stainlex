/**
 * Where an adoption fixture's custom code comes from (task 641): the brief's real C0 where the pinned
 * tree has one, and the committed synthetic overlay of its language.
 */
export interface ICustomCodeSource {
  /**
   * The pinned tree's custom-code directories copied into N0 as they are (real C0), relative to its
   * root; empty when the pin has none.
   */
  realDirectories: string[];
  /** The pinned tree they are copied from. */
  pinnedTree: string;
  /** The overlay's directory under `test/fixtures/adoption/custom-code-overlay/`. */
  overlayLanguage: string;
  /** The anchor property's description, which the overlay's generated-line edit finds. */
  anchorDescription: string;
  /** The anchor operation's path, whose file the overlay's second generated-line edit finds. */
  anchorOperationPath: string;
}
