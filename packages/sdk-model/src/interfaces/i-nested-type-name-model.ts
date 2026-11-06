/**
 * Where an inline object nested in a named type is named (F7: nested types under their parent).
 *
 * @remarks
 * The name `<Parent><Property>` is `parentNames` joined, then `name`: `AccountCreateParamsAddress`.
 * A target writer that nests types (TypeScript's `AccountCreateParams.Address`) joins them its own way.
 */
export interface INestedTypeNameModel {
  /**
   * The names from the named root type down to the object's parent, for example
   * `['AccountCreateParams']`, or `['AccountCreateParams', 'Address']` one level deeper.
   */
  parentNames: readonly string[];
  /**
   * The object's own name, from the property that holds it, PascalCase (`Address`); an array
   * property's item is named after the property's singular (`scopes` gives `Scope`).
   */
  name: string;
}
