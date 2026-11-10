/**
 * The version of the `--format json` result schema that `stainlex schema --result` prints, and the
 * `schemaVersion` every result carries (F42).
 *
 * @remarks
 * Bumped only on a breaking change: a key removed, renamed or retyped, or a value a consumer could
 * not have accepted before. An added optional key is not breaking.
 *
 * Version 2 (M3 task 231, ruling OM-5): a diagnostic may carry `patch` (F4), which the closed v1
 * diagnostic schema refuses.
 *
 * Version 3 (M6 task 543): a diagnostic's location carries `surface` (F41), which the closed v2
 * diagnostic schema refuses.
 */
export const cliResultSchemaVersion = 3;
