/**
 * Why a `use` step cannot be expanded (F48, 2026-12-12): the check it names does not exist, or the uses run in a
 * cycle.
 */
export interface ICheckUseProblem {
  /** The check names from the check being expanded to the one that failed, such as `a`, `b`, `a` for a cycle. */
  chain: string[];
  /** `true` for a cycle (`Monitor/UsedCheckCycle`), `false` for an unknown check (`Monitor/UsedCheckUnknown`). */
  isCycle: boolean;
}
