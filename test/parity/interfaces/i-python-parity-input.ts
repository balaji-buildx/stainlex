/**
 * What the Python parity proof (M7 task 634) builds and compares for one Python row of the fixture
 * matrix: the config and spec stainlex builds the new SDK from, and the pinned tree the baseline is.
 */
export interface IPythonParityInput {
  /** The fixture matrix row's `id`. */
  fixtureId: string;
  /** The config, relative to the repository root. A real config is built exactly as pinned. */
  configPath: string;
  /**
   * The SHA-256 the config must have when it comes from a fetch cache (honcho and lumaai, whose
   * config repositories declare no licence, so no copy is committed); `null` for a committed config.
   */
  configSha256: string | null;
  /**
   * Whether the config is stainlex-derived (tier B), so its targets may be cut to `python` alone. A
   * real config is never edited.
   */
  isDerivedConfig: boolean;
  /**
   * The fixture's `reference.json`, relative to the repository root, whose `specCacheFile` and
   * `specSha256` pin the spec.
   */
  referencePath: string;
  /** The pinned SDK tree `pnpm reference:fetch` stores, relative to the repository root. */
  baselineDirectory: string;
  /** The full ref the baseline is committed under, which the parity runner resolves. */
  baselineRef: string;
  /** What the baseline is, for the result's reader: where it comes from and what it lacks. */
  baselineNote: string;
}
