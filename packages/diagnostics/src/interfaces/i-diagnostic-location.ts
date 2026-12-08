import type { IConfigLocation } from './i-config-location.js';
import type { ISpecLocation } from './i-spec-location.js';
import type { ISurfaceLocation } from './i-surface-location.js';

/**
 * Where a diagnostic points. A finding can concern the spec, the config, an SDK surface symbol, any mix, or none.
 *
 * @remarks
 * Every part is `null` rather than optional, so the JSON output always carries the same keys.
 */
export interface IDiagnosticLocation {
  /** The position in the spec, or `null` when the finding is not about the spec. */
  spec: ISpecLocation | null;
  /** The position in the config, or `null` when the finding is not about the config. */
  config: IConfigLocation | null;
  /** The SDK surface symbol, or `null` when the finding is not about a surface change (F41). */
  surface: ISurfaceLocation | null;
}
