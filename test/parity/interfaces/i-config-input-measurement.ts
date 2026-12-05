import type { IClassifiedSurfaceDifference } from './i-classified-surface-difference.js';

/**
 * What the config-input rules (task 640) found on one real-config pin: its public-surface
 * differences, and for each rule the rows it alone matches.
 */
export interface IConfigInputMeasurement {
  /** How many differences the pin's check 2 diff has, before any rule reads them. */
  differenceCount: number;
  /** The rows each config-input rule matches when it is the only rule, by rule id; empty when none. */
  matchedRowsByRule: ReadonlyMap<string, readonly IClassifiedSurfaceDifference[]>;
}
