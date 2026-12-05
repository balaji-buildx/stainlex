import * as qs from '../qs/stringify';

/**
 * How a query string encodes arrays and nested objects: the SDK's `query_settings.array_format` and
 * `nested_format`.
 */
export type QueryFormat = {
  arrayFormat: 'comma' | 'repeat' | 'indices' | 'brackets';
  nestedFormat: 'brackets' | 'dots';
};

/**
 * The query format this SDK sends, which the client passes to `stringifyQuery`.
 */
export const queryFormat: QueryFormat = {
  arrayFormat: /* @stainlex-slot queryArrayFormat */ 'comma',
  nestedFormat: /* @stainlex-slot queryNestedFormat */ 'brackets',
};

/**
 * Encodes a request's query as a query string, without the leading `?`, through the vendored qs
 * (`internal/qs`), as an SDK with an object-typed query parameter does (hypeman-ts `22f83f9d`
 * `src/internal/utils/query.ts`: `qs.stringify(query, { arrayFormat: 'comma' })`).
 *
 * This file ships as `internal/utils/query.ts` in place of the runtime's own encoder, and only in an
 * SDK that ships `internal/qs`. The array format is passed to qs as it is; a `dots` nested format is
 * qs's `allowDots` (UNCONFIRMED: no pinned SDK shows a qs SDK with `nested_format: dots`).
 *
 * @param query - the query.
 * @param format - the array and nested formats; this SDK's `queryFormat` when not given, so the
 *   reference one-argument call (`stringifyQuery(query)`) encodes as the client does.
 */
export function stringifyQuery(
  query: object | Record<string, unknown>,
  format: QueryFormat = queryFormat,
): string {
  return qs.stringify(query, { arrayFormat: format.arrayFormat, allowDots: format.nestedFormat === 'dots' });
}
