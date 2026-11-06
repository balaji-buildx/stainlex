/**
 * One nested name that clashed, and the fallback it got instead (F7).
 */
export interface INestedNameCollision {
  /** The names down to the nested type's owner. */
  parentNames: readonly string[];
  /** The name it would have had. */
  name: string;
  /** The name it gets. */
  fallback: string;
  /**
   * What it clashes with: `a sibling`, `an ancestor` or `<Name>, a type name a target writer
   * reserves`.
   */
  clash: string;
  /** Whether the name is a union variant's, so the fix is to rename the variant, not a property. */
  isVariant: boolean;
}
