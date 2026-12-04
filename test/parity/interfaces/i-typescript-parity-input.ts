/**
 * What the TS parity proof (M7 task 633) builds and compares for one TypeScript row of the fixture
 * matrix: the config and spec stainlex builds the new SDK from, and the trees the baseline is made of.
 */
export interface ITypescriptParityInput {
  /** The fixture matrix row's `id`. */
  fixtureId: string;
  /** The config, relative to the repository root. A tier A config is built exactly as pinned. */
  configPath: string;
  /**
   * Whether the config is stainlex-derived (tier B), so its targets may be cut to `typescript`
   * alone, as the M3 parity check builds it. A real config (tier A) is never edited.
   */
  isDerivedConfig: boolean;
  /**
   * The fixture's `reference.json`, relative to the repository root, whose `specCacheFile` and
   * `specSha256` pin the spec.
   */
  referencePath: string;
  /** The git-ignored cache its fetcher stores the spec and the SDK's files in, relative to the root. */
  cacheDirectory: string;
  /**
   * The trees the baseline is assembled from, relative to the repository root, laid one over the
   * next in order; within one tree only the listed top-level entries are taken.
   */
  baselineSources: readonly ITypescriptBaselineSource[];
  /** The full ref the assembled baseline is committed under, which the parity runner resolves. */
  baselineRef: string;
  /** What the baseline is, for the result's reader: where each tree comes from and what it lacks. */
  baselineNote: string;
}

/**
 * One tree a TypeScript baseline is assembled from.
 */
export interface ITypescriptBaselineSource {
  /** The tree, relative to the repository root. */
  directory: string;
  /** The top-level entries taken from it; empty for all of them. */
  entries: readonly string[];
}
