/**
 * The shape a string of each format must have for a test value to be judged against another union
 * variant (T8b): a string that does not have it is certainly refused by a server that checks the
 * format, as the generated tests' mock does.
 *
 * @remarks
 * Each pattern is looser than the format's own rule (RFC 3339 dates, RFC 4122 UUIDs, RFC 5321
 * addresses, RFC 3986 URIs, RFC 1123 host names, RFC 4648 base64), so it only ever says "refused" when
 * the value is refused: `TestValueMatchService` uses a refusal to prove that a value matches one
 * variant alone, and a wrong refusal would send a value that still matches two. A format not listed
 * here is never refused. These shapes are stainlex's own reading, UNCONFIRMED against Stainless and
 * against the exact checks of Prism or Steady.
 */
export const formatShapePatterns: ReadonlyMap<string, RegExp> = new Map([
  ['uuid', /^(?:urn:uuid:)?[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i],
  ['date', /^\d{4}-\d{2}-\d{2}$/],
  ['date-time', /^\d{4}-\d{2}-\d{2}[t\s]\d{2}:\d{2}/i],
  ['ipv4', /^\d{1,3}(?:\.\d{1,3}){3}$/],
  ['ipv6', /^[0-9a-f:.]*:[0-9a-f:.]*$/i],
  ['email', /^[^\s@]+@[^\s@]+$/],
  ['uri', /^[a-z][a-z0-9+.-]*:/i],
  ['hostname', /^[a-z0-9.-]+$/i],
  ['byte', /^[a-z0-9+/]*={0,2}$/i],
]);

/**
 * The exact rule of each format a spec example is judged by before a test takes it (M2c task 123):
 * the `fastFormats` patterns of ajv-formats 2.1.1, the library Prism 5.16.0 validates formats with
 * (`prism-http` `validator/validators/utils.js`).
 *
 * @remarks
 * `formatShapePatterns` is looser on purpose, so it only ever refuses a value the mock refuses; an
 * example needs the opposite, a value the mock accepts, so it is judged by these. Prism uses
 * ajv-formats' `full` mode, which also checks that the date exists; these patterns do not (a day 31
 * of a 30-day month passes here). A format not listed here falls back to its loose shape.
 */
export const exactFormatPatterns: ReadonlyMap<string, RegExp> = new Map([
  ['date', /^\d\d\d\d-[0-1]\d-[0-3]\d$/],
  [
    'date-time',
    /^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i,
  ],
  ['uuid', /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i],
  ['ipv4', /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/],
]);
