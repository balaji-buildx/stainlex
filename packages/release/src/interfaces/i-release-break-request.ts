import type { ISuppressionRule } from '@stainlex/diagnostics';
import type { ISurfaceReader } from '@stainlex/surface';

/**
 * What the release PR's breaks are detected from in the SDK repository (F41, F38): the public
 * surface at the last release against the surface on `next`.
 */
export interface IReleaseBreakRequest {
  /** The SDK repository's working directory; its root is the SDK the reader reads. */
  readonly repositoryPath: string;
  /**
   * The last release's revision, the tag of the manifest's version as `include-v-in-tag` writes it
   * (`v1.3.0`), or `null` when nothing was released yet, so there is no surface to break.
   */
  readonly baseRevision: string | null;
  /** The revision the release PR is planned from: `next`. */
  readonly headRevision: string;
  /** Reads the repository's target's public surface. */
  readonly reader: ISurfaceReader;
  /**
   * The `diagnostics.ignored` rules of the config that builds the SDK; a `Breaking/SurfaceChanged`
   * entry at `<target>:<symbol>` acknowledges that break and gives its reason (F41, task 543).
   */
  readonly suppressionRules: readonly ISuppressionRule[];
}
