/**
 * The flags of `stainlex migrate`, as commander parses them (F46, F42).
 */
export interface IMigrateCommandOptions {
  /** `--out <dir>`: the directory the Markdown and the JSON report are both written to; absent to write neither. */
  out?: string;
  /** `--write`: rewrite the config's `$schema` comment and `targets.node`. */
  write: boolean;
}
