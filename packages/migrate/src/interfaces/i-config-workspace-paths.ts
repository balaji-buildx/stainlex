/**
 * The inputs a config repository's workspace file names, as POSIX paths from the repository root
 * (rung 4 looks for the commits that change them).
 */
export interface IConfigWorkspacePaths {
  /** The workspace file they were read from. */
  workspaceFile: string;
  /** Its `stainless_config`. */
  configPath: string;
  /** Its `openapi_spec`, or `null` when it names none. */
  specPath: string | null;
}
