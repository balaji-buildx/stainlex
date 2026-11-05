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
