import type { SurfaceDifferenceClass } from '../enums/surface-difference-class.enum.js';
import type { ISurfaceDifference } from './i-surface-difference.js';

/** A surface difference with the rule that classes it, as the committed difference list holds it. */
export interface IClassifiedSurfaceDifference extends ISurfaceDifference {
  /** The matching rule's id; `null` when no rule matches. */
  ruleId: string | null;
  /** The matching rule's class; `null` when no rule matches. */
  differenceClass: SurfaceDifferenceClass | null;
}
