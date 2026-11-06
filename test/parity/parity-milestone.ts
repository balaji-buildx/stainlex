import { Milestone } from './enums/milestone.enum.js';

/**
 * The milestone stainlex has reached. Declared once, here (parity gate plan §3).
 *
 * @remarks
 * A case due at or before it must pass. A case due later runs as an expected failure, and passing
 * fails the run with "promote this case", so the manifest never lags the code. Adaptations whose
 * removal milestone is later than this are applied to the spec and config before the build.
 */
export const currentMilestone: Milestone = Milestone.m2a;

/** Every milestone, in delivery order. */
export const milestoneOrder: readonly Milestone[] = Object.values(Milestone);

/**
 * Says whether one milestone comes at or before another.
 *
 * @param milestone - the milestone asked about.
 * @param reference - the milestone it is compared with; the current one by default.
 * @returns `true` when `milestone` is delivered no later than `reference`.
 */
export function isReachedBy(
  milestone: Milestone,
  reference: Milestone = currentMilestone,
): boolean {
  return milestoneOrder.indexOf(milestone) <= milestoneOrder.indexOf(reference);
}
