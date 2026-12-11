/**
 * What `monitor import runscope` asks for (F48, appendix D.2, appendix F.1).
 */
export interface IRunscopeImportRequest {
  /** The Runscope export files to read; empty when pulling a bucket. */
  filePaths: string[];
  /** The `--bucket` key to pull through the Runscope API, or `null` to read files only. */
  bucketKey: string | null;
  /** The `--token-env` variable that holds the Runscope token (default `RUNSCOPE_ACCESS_TOKEN`). */
  tokenVariable: string;
  /** The `--api-url` of the Runscope API. */
  apiBaseUrl: string;
  /** The `--out` directory the check files and the report go under. */
  outputDirectory: string;
  /** Whether `--dry-run` is on: plan the files, write none. */
  isDryRun: boolean;
  /** The process environment core passes in, which holds the token. */
  environment: Readonly<Record<string, string>>;
}
