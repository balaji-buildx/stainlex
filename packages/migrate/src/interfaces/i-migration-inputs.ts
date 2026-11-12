/**
 * What a migration read: the files, how the config was found and what each file hashes to
 * (compatibility mode §6, section 1).
 *
 * @remarks
 * Every path is relative to the workspace root and POSIX-separated, so the report is the same on
 * every machine (P3).
 */
export interface IMigrationInputs {
  /** The config file. */
  configPath: string;
  /** The hosted project name the workspace file records, or `null`. Recorded and never used. */
  projectName: string | null;
  /** The specs, in the order discovery gave them. */
  specPaths: readonly string[];
  /** The workspace file discovery read, or `null` when there is none. */
  workspaceFilePath: string | null;
  /** The discovery rule that matched the config file, worded as `ConfigDiscoveryStep` words it. */
  discoveryRule: string;
  /** The config's input hash (`InputHashService.md5Hex` of its bytes). */
  configHash: string;
  /** The specs' input hash (`InputHashService.hashSpecSources`), taken before any transform; `null` when the spec did not load. */
  specHash: string | null;
  /** How many `openapi.transforms` entries the config lists (failures are findings); `null` when the config did not validate. */
  transformCount: number | null;
}
