/**
 * One type as the public surface states it, normalised so that two SDKs that print the same type
 * differently compare equal (task 220, review focus 2).
 *
 * @remarks
 * `null` and `undefined` at the top of a union leave the text and become the two flags, so a
 * nullability difference shows as one field rather than as different text. In the text, whitespace is
 * collapsed, union and intersection members are sorted and deduplicated, `T[]` reads `Array<T>`, string
 * literals take double quotes, and a qualified name keeps only its last part (`Shared.Model` reads
 * `Model`), because the qualifier names an import alias, which is layout, not surface.
 */
export interface ISurfaceType {
  /** The normalised type text, without a top-level `null` or `undefined`. */
  text: string;
  /** Whether the type, at its top level, admits `null`. */
  isNullable: boolean;
  /** Whether the type, at its top level, names `undefined`. */
  isUndefinable: boolean;
}
