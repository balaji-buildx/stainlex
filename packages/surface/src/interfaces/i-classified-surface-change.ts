import type { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import type { ISurfaceChange } from './i-surface-change.js';

/** One surface change with the verdict its target's compatibility rules gave it. */
export interface IClassifiedSurfaceChange {
  /** The change. */
  change: ISurfaceChange;
  /** What it means for the SDK's existing callers. */
  verdict: CompatibilityVerdict;
}
