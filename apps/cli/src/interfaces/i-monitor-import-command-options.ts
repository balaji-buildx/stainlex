/**
 * The flags of `stainlex monitor import runscope`, as commander parses them (F48, design §3.4).
 */
export interface IMonitorImportCommandOptions {
  /** `--bucket <key>`: the bucket to pull through the Runscope API; absent to read files only. */
  bucket?: string;
  /** `--token-env <NAME>`: the variable that holds the Runscope token. */
  tokenEnv: string;
  /** `--api-url <url>`: the Runscope API's base URL. */
  apiUrl: string;
  /** `--out <dir>`: the directory the check files and the report go under. */
  out: string;
  /** `--dry-run`: plan the files, write none; `false` when not given. */
  dryRun: boolean;
}
