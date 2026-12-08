import type { ICustomCodeOverlay } from './i-custom-code-overlay.js';

/**
 * What a preview target's parity run laid over the new SDK (task 639): the custom-code files, and
 * the baseline manifest lines carried for them (Go's `go.mod` requirements, task 639 round 4c),
 * written to `custom-code.json` beside the result.
 */
export interface ILaidCustomCode extends ICustomCodeOverlay {
  /**
   * The baseline manifest lines carried into the new SDK's manifest for the custom code, in the
   * baseline's order, as the target's `carryCustomCodeRequirements` returns them; empty for none.
   */
  carriedRequirements: readonly string[];
}
