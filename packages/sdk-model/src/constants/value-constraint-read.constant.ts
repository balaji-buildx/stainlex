import type { IOpenApiSchema } from '@stainlex/openapi';

import type { IValueConstraintsModel } from '../interfaces/i-value-constraints-model.js';

/**
 * Reads a numeric bound: a 3.1 numeric `exclusiveMinimum` is the bound itself and wins over
 * `minimum`; a 3.0 boolean only marks `minimum` exclusive.
 */
const readBound = (
  inclusive: number | undefined,
  exclusive: boolean | number | undefined,
): number | null => (typeof exclusive === 'number' ? exclusive : (inclusive ?? null));

/** Whether a bound is exclusive: a 3.1 number, or a 3.0 `true`. */
const isExclusive = (exclusive: boolean | number | undefined): boolean =>
  exclusive !== undefined && exclusive !== false;

/**
 * Reads a schema's bounds, lengths and pattern into one form (F7).
 *
 * @param schema - the schema, scalar or the one holding a lone `allOf`.
 * @returns the constraints, or `null` when the schema states none of them.
 */
export const readValueConstraints = (schema: IOpenApiSchema): IValueConstraintsModel | null => {
  const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, minLength, maxLength } = schema;
  const stated = [minimum, maximum, exclusiveMinimum, exclusiveMaximum, minLength, maxLength];
  if (stated.every((value) => value === undefined) && schema.pattern === undefined) {
    return null;
  }
  return {
    minimum: readBound(minimum, exclusiveMinimum),
    maximum: readBound(maximum, exclusiveMaximum),
    isMinimumExclusive: isExclusive(exclusiveMinimum),
    isMaximumExclusive: isExclusive(exclusiveMaximum),
    minLength: minLength ?? null,
    maxLength: maxLength ?? null,
    pattern: schema.pattern ?? null,
  };
};
