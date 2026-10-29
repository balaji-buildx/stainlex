import type { IConfigLocation } from './i-config-location.js';
import type { ISpecLocation } from './i-spec-location.js';

/**
 * Where a diagnostic points. A finding can concern the spec, the config, both, or neither.
 *
 * @remarks
 * Both halves are `null` rather than optional, so the JSON output always carries the same keys.
 */
export interface IDiagnosticLocation {
  /** The position in the spec, or `null` when the finding is not about the spec. */
  spec: ISpecLocation | null;
  /** The position in the config, or `null` when the finding is not about the config. */
  config: IConfigLocation | null;
}
