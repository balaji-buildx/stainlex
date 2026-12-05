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
  /**
   * The names from below the named root down to the object, its own last: each object's name, and
   * before a union's variant the name of the property that holds the union. A variant keeps its
   * own name where `name` takes a clash's fallback, since the property tells it apart. For
   * `Generation.request`'s `GenerationRequest` variant, `['Request', 'GenerationRequest']`.
   *
   * @remarks
   * A writer with one flat namespace per module names the object from them, as Stainless's Python
   * SDKs do (`RequestGenerationRequest`, `L types/generation.py:126@6360134`; F22, M7 parity round 3).
   */
  pathNames: readonly string[];
  /**
   * Whether the named root is a component schema: a declared model, or a params or response type
   * whose schema is a `$ref` to one. Python starts such a root's nested names at the property
   * (`Agency` in `O types/shared/references.py@b90fe1f`), and an inline root's after the root
   * (`TripDetailRetrieveResponseDataEntry…`, `O types/trip_detail_retrieve_response.py@b90fe1f`).
   */
  isComponentRoot: boolean;
}
