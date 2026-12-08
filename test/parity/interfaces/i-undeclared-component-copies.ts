/**
 * The generated SDK's inline copies of spec components the derived config declares no model for
 * (the undeclared-component cause, ruling OM-11), found by aligning each holder member's two type
 * texts (`listUndeclaredComponentCopies`).
 */
export interface IUndeclaredComponentCopies {
  /**
   * The export path of each copy: a generated-only type that a holder member names where the
   * reference names a type only the real config declares (`MessageCreateParams.Message` where the
   * reference names `MessageParam`).
   */
  roots: ReadonlySet<string>;
  /** The symbols of the holder members whose two texts differ by those copies alone. */
  holders: ReadonlySet<string>;
}
