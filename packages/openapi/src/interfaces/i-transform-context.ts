import type { IKeyPositionIndex, ITransformConfig } from '@stainlex/config';

/**
 * What the transform stage applies, and where the config says it.
 */
export interface ITransformContext {
  /** The validated `openapi.transforms`, in declared order; empty when there are none. */
  transforms: readonly ITransformConfig[];
  /**
   * The config's key positions, so every finding and written node names its entry's line, or
   * `null` when the transforms did not come from a file. With `null`, written nodes get no
   *   config origin, so `configOriginOf` answers `null` for them and `positionOf` cannot tell
   *   them from nodes read from the spec.
   */
  configPositions: IKeyPositionIndex | null;
}
