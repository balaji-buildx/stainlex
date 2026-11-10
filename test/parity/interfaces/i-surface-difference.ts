import type { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';

/**
 * One row of the public-surface diff: one aspect of one symbol that differs between the reference SDK
 * and the generated SDK.
 */
export interface ISurfaceDifference {
  /**
   * What differs: an export path (`Anthropic.Messages`), a member as `path#name` (a static one as
   * `path#static name`), a resource method path (`messages.batches.create`), or a `src/` file path
   * without its extension.
   */
  symbol: string;
  /** Which aspect of it differs. */
  aspect: SurfaceDifferenceAspect;
  /** The reference side's value, rendered from the normalised model; `null` when absent there. */
  reference: string | null;
  /** The generated side's value, rendered the same way; `null` when absent there. */
  generated: string | null;
  /**
   * The module the reference declares the symbol in, else the generated SDK; for a file row, the
   * file; for a resource method, `null`. A classification rule can match it.
   */
  module: string | null;
}
