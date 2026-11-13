/**
 * The string `format`s the v1 surface writes, and the Go type of each; every other format is refused
 * until a pin shows it.
 *
 * @remarks
 * Each field keeps its format in a `format:"…"` tag after its `json` and `api` tags.
 * - `uuid` stays a `string` (L:card.go:1203@008aeaf, a params field; L:account.go:129@008aeaf, a response field).
 * - `date-time` is a `time.Time` (L:account.go:131@008aeaf, a response field;
 *   L:authrulev2backtest.go:206@008aeaf, a params field).
 * - L also shows `date`, `uri` and `byte`, and lists of `uuid` items; none is written yet (UNCONFIRMED
 *   beyond the lines above).
 */
export const goV1StringFormats: ReadonlyMap<string, string> = new Map([
  ['uuid', 'string'],
  ['date-time', 'time.Time'],
]);
