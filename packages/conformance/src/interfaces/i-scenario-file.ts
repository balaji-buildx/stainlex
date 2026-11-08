/**
 * One file found under a scenarios root, read and not yet parsed.
 */
export interface IScenarioFile {
  /** Its path below the scenarios root, one entry per folder or file name. */
  segments: readonly string[];
  /** Its path relative to the repository, `/`-separated. */
  path: string;
  /** Its bytes, exactly as read. */
  rawBytes: Uint8Array;
}
