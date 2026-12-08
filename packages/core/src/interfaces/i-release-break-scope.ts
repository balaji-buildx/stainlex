import type { ISuppressionRule } from '@stainlex/diagnostics';

/**
 * What release mode and `release status` hand the break finder (F41, F38; M6 tasks 591, 577-B and
 * 578): the SDK repository's public surface at the last release against a head revision, judged with
 * the config's ignore rules.
 *
 * @remarks
 * It mirrors task 578's `IReleaseBreakRequest` (`@stainlex/release`) without its surface reader,
 * which the finder picks for `targetName`.
 */
export interface IReleaseBreakScope {
  /** The SDK repository's working directory. */
  readonly repositoryPath: string;
  /**
   * The tag of the manifest's version (`v1.3.0` under `include-v-in-tag`), or `null` before a first
   * release. A squash merge does not change it: the surface is read from the tag's own tree.
   */
  readonly baseRevision: string | null;
  /** The commit the next release is planned from: `next`'s tip in release mode, `HEAD` in `release status`. */
  readonly headRevision: string;
  /** The repository's target name, such as `typescript`: it picks the surface reader. */
  readonly targetName: string;
  /** The config's `diagnostics.ignored` rules, which acknowledge a detected break (F41). */
  readonly suppressionRules: readonly ISuppressionRule[];
}
