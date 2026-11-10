import type { SurfaceChecklistItem } from '../enums/surface-checklist-item.enum.js';
import type { IRuleCounts } from '../interfaces/i-rule-counts.js';

/**
 * Output parity check 2 measured the surfaces, and they are not yet at parity: *fix* (or unclassed)
 * rows remain, or a structural checklist row does not hold. Before the parity case's milestone this
 * is the one failure it is expected to show; any other error is a broken harness.
 */
export class SurfaceFixRowsRemainException extends Error {
  /**
   * @param remainingByRule - the *fix* and unclassed rows left, counted by rule.
   * @param failingChecklistItems - the checklist rows that do not hold.
   */
  constructor(
    readonly remainingByRule: IRuleCounts,
    readonly failingChecklistItems: readonly SurfaceChecklistItem[],
  ) {
    const counts = Object.entries(remainingByRule).map(
      ([ruleId, count]) => `${ruleId} ${String(count)}`,
    );
    const rows = counts.length === 0 ? 'none' : counts.join(', ');
    const items = failingChecklistItems.length === 0 ? 'none' : failingChecklistItems.join(', ');
    super(
      `The public surfaces are not at parity. Rows left by rule: ${rows}. Checklist rows that fail: ${items}.`,
    );
    this.name = 'SurfaceFixRowsRemainException';
  }
}
