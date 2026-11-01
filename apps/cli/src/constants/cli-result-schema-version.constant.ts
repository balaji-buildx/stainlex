/**
 * The version of the `--format json` result schema that `stainlex schema --result` prints, and the
 * `schemaVersion` every result carries (F42).
 *
 * @remarks
 * Bumped only on a breaking change: a key removed, renamed or retyped, or a value a consumer could
 * not have accepted before. An added optional key is not breaking.
 */
export const cliResultSchemaVersion = 1;
