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
 * the patterns of ajv-formats 2.1.1, the library Prism 5.16.0 validates formats with
 * (`prism-http` `validator/validators/utils.js`, which calls `addFormats(ajv)` and so takes its
 * default `full` mode).
 *
 * @remarks
 * `formatShapePatterns` is looser on purpose, so it only ever refuses a value the mock refuses; an
 * example needs the opposite, a value the mock accepts, so it is judged by these. `date` and
 * `date-time` are the `fastFormats` patterns, with `date-time`'s hour bounded to `00`-`23` as the
 * `full` mode's `time()` bounds it (`formats.js:94-105`, fix round 2, N1; the `23:59:60` branch is
 * kept). The `full` mode also checks that the date exists, which these patterns do not (a day 31 of
 * a 30-day month passes them), so `hasExistingDate` checks it beside them. The `full` mode accepts a
 * `date-time` with no zone, which this pattern refuses: only ever stricter. `uuid` and `ipv4` are
 * the same in both modes. `email`, `hostname`, `ipv6`, `uri` and `byte` are the `fullFormats`
 * rules, copied from `dist/formats.js` (task 474 fix round 1): `uri` folds the `NOT_URI_FRAGMENT`
 * test (a `/` or a `:`) into a lookahead, and `byte` drops the `gm` flags, which change nothing for
 * a value of one line. Every format `formatShapePatterns` lists has an exact rule here, so no
 * example is judged by a loose shape alone.
 */
export const exactFormatPatterns: ReadonlyMap<string, RegExp> = new Map([
  ['date', /^\d\d\d\d-[0-1]\d-[0-3]\d$/],
  [
    'date-time',
    /^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i,
  ],
  ['uuid', /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i],
  ['ipv4', /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/],
  [
    'email',
    /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i,
  ],
  [
    'hostname',
    /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i,
  ],
  [
    'ipv6',
    /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i,
  ],
  [
    'uri',
    /^(?=.*[/:])(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i,
  ],
  ['byte', /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/],
]);

/** The formats whose value starts with a calendar date, `YYYY-MM-DD`, which must exist. */
export const calendarDateFormats: readonly string[] = ['date', 'date-time'];

/**
 * Whether the calendar date a `date` or `date-time` value starts with exists, as ajv-formats' `full`
 * mode checks it (`date`): a month of 1 to 12 and a day no later than the month's last, February
 * having 29 days in a Gregorian leap year (task 138 fix 3 review).
 *
 * @param text - a value that already matches its format's exact pattern.
 * @returns `false` for a date such as `2023-02-29`, `2022-04-31` or `2023-13-01`.
 */
export const hasExistingDate = (text: string): boolean => {
  const [year, month, day] = text.slice(0, 10).split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    return false;
  }
  // A UTC date rolls an impossible day or month over into the next, so only an existing one round-trips.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
