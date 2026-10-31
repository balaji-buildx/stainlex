import type { IAdaptablePathItem } from './i-adaptable-path-item.js';

/**
 * The reference spec, as the adaptations read it.
 *
 * @remarks
 * Only the top level is checked at run time. Below it the shape is trusted, because the spec is
 * pinned by its SHA-256 and so is known exactly.
 */
export interface IAdaptableSpec {
  /** Every path. */
  paths: Record<string, IAdaptablePathItem>;
}
