/**
 * Which side of a surface difference holds the symbol (M3 design §3.1): a rule may class only the
 * rows of one side, so a symbol missing on the other side is never swept up with a changed one.
 */
export enum SurfaceDifferenceSide {
  /** The reference has a value and the generated SDK has none. */
  referenceOnly = 'referenceOnly',
  /** The generated SDK has a value and the reference has none. */
  generatedOnly = 'generatedOnly',
  /** Both sides have a value, and they differ. */
  both = 'both',
}
