import type { INamingOverrideModel } from './i-naming-override-model.js';

/**
 * Where one schema's `x-stainless-naming` has ended up so far in a build, kept so that a union
 * normalizer V1 merges away is reported only when no other use of it carries its overrides (F7).
 */
export interface INamingOverrideCarrier {
  /**
   * How many types built from the schema carry its overrides: one for each type built from it, less
   * one for each use that normalizer V1 then merged away, whose types are not written.
   */
  carrierCount: number;
  /** The schema's overrides once a merge has dropped them at a use; empty until then. */
  mergedOverrides: readonly INamingOverrideModel[];
}
