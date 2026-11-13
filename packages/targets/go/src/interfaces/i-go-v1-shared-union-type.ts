/**
 * One type of the v1 `shared` package that wraps a primitive union variant (`shared.UnionString`).
 */
export interface IGoV1SharedUnionType {
  /** The type's name in the `shared` package, for example `UnionString`. */
  name: string;
  /** Its underlying Go type, for example `string`. */
  underlyingType: string;
  /** The zero value `reflect.TypeOf` is given in a registration, for example `""`. */
  zeroValue: string;
  /** The `gjson` type filters it is registered under, one `apijson.UnionVariant` each. */
  typeFilters: readonly string[];
}
