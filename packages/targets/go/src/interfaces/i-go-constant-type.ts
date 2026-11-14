/**
 * One v2 `shared/constant` type: a string constant's value and the type that always marshals it
 * (`type Text string // Always "text"`, A:shared/constant/constants.go:34-60@80df704).
 */
export interface IGoConstantType {
  /** The constant's value, for example `char_location`. */
  value: string;
  /** Its type name in package `constant`, for example `CharLocation`. */
  typeName: string;
}
