/**
 * The flags of `stainlex monitor generate`, as commander parses them (F48, design §3.4).
 */
export interface IMonitorGenerateCommandOptions {
  /** `--out <dir>`: the directory the starter checks are written to. */
  out: string;
  /** `--dry-run`: plan the files, write none; `false` when not given. */
  dryRun: boolean;
}
