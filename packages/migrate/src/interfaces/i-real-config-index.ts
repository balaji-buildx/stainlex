/**
 * A finding a real config is expected to raise as an Error, because the key it names belongs to a
 * later phase.
 */
export interface IRealConfigExpectedFinding {
  /** The diagnostic code, e.g. `Config/NotYetHonoured`. */
  code: string;
  /** The config key path the finding points at. */
  key: string;
  /** The feature that owns the key. */
  owner: string;
  /** The phase that ships the feature. */
  phase: number;
}

/**
 * One real public config in `test/fixtures/config/real/index.json`: the directory and the source
 * its own `source.json` records.
 */
export interface IRealConfigIndexEntry {
  /** The directory name under `test/fixtures/config/real/`. */
  name: string;
  /** The URL of the config at the pinned commit. */
  url: string;
  /** The commit the config was taken from. */
  commit: string;
  /** The licence the source repository declares. */
  licence: string;
  /**
   * The config's OpenAPI spec, for a config whose keys are all documented: the pinned file's path
   * from the repository root, or `unavailable` when no public source is recorded. Absent for a
   * config that has undocumented keys, which the build check does not run.
   */
  spec?: string;
  /** Why the spec is `unavailable`. */
  reason?: string;
  /** The Errors the build is expected to raise, each for a key owned by a later phase. */
  expected?: readonly IRealConfigExpectedFinding[];
}

/**
 * The listing of every real config the F46 acceptance runs over. Its length is the count; it is
 * never a literal in a spec.
 */
export interface IRealConfigIndex {
  /** The real configs, sorted by name. */
  configs: readonly IRealConfigIndexEntry[];
}
