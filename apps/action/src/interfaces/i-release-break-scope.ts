import type { IReleaseTarget } from './i-release-target.js';

/**
 * What release mode hands the break finder (F41, F38; M6 tasks 591 and 578): the SDK repository's
 * public surface at the last release against `next`, judged with the config's ignore rules.
 *
 * @remarks
 * It mirrors task 578's `IReleaseBreakRequest` (`@stainlex/release`) without its surface reader,
 * which the finder picks for `target.name`, so the finder is a thin adapter over 578's
 * `ReleaseBreakDetectionService.detectBreaks` once both are merged.
 */
export interface IReleaseBreakScope {
  /** The SDK repository's working directory. */
  readonly repositoryPath: string;
  /**
   * The tag of the manifest's version (`v1.3.0` under `include-v-in-tag`), or `null` before a first
   * release. A squash merge does not change it: the surface is read from the tag's own tree.
   */
  readonly baseRevision: string | null;
  /** `next`'s tip, the commit the release PR is planned from. */
  readonly headRevision: string;
  /** The repository's target: its name picks the surface reader, and its ignore rules acknowledge breaks. */
  readonly target: IReleaseTarget;
}
