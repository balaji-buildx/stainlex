import type { JsonValue } from '@stainlex/config';

/**
 * A `call` step's `with` arguments, sorted by where each one travels (appendix A.2).
 */
export interface IPlacedArguments {
  /** Path parameters by wire name, as text, not yet encoded. */
  path: Record<string, string>;
  /** Query pairs by wire name; an array argument gives one pair per element. */
  query: Array<[string, string]>;
  /** Header parameters by lower-case wire name. */
  headers: Record<string, string>;
  /** Cookie parameters by wire name. */
  cookies: Record<string, string>;
  /** Body fields by wire name; for a spread body, by the variant's field name. */
  body: Record<string, JsonValue>;
  /** The body sent whole (`IMethodModel.bodyParameterName`), or `undefined` when the body is not sent whole. */
  wholeBody: JsonValue | undefined;
}
