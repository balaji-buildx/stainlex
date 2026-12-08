/**
 * The named type a params or response type's nested objects are named under (F7), and whether it is a
 * component schema (`INestedTypeNameModel.isComponentRoot`).
 */
export interface INestedNamingRoot {
  /** The params or response type's name, or `null` when it has none, so nothing is named under it. */
  name: string | null;
  /** Whether its schema is a `$ref` to a component schema. */
  isComponentRoot: boolean;
}
