/**
 * The bounds of a parameter's schema that an adaptation may remove.
 */
export interface IAdaptableSchema {
  /** The inclusive lower bound. */
  minimum?: number;
  /** The exclusive lower bound: a number in OpenAPI 3.1, a flag on `minimum` in 3.0. */
  exclusiveMinimum?: number | boolean;
}
