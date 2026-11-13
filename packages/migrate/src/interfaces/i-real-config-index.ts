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
}

/**
 * The listing of every real config the F46 acceptance runs over. Its length is the count; it is
 * never a literal in a spec.
 */
export interface IRealConfigIndex {
  /** The real configs, sorted by name. */
  configs: readonly IRealConfigIndexEntry[];
}
