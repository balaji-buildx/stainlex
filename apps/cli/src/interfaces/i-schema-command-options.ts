/**
 * The flags of `stainlex schema`, as commander parses them (F42).
 */
export interface ISchemaCommandOptions {
  /** `--result`: print the `--format json` result schema instead of the config schema. */
  result: boolean;
}
