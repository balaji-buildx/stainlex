import type { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import type { SurfaceDifferenceSide } from '../enums/surface-difference-side.enum.js';
import type { ISurfaceTextRewrite } from './i-surface-text-rewrite.js';

/**
 * One measured shape of a classification rule's rows (`ISurfaceClassificationRule.alternatives`):
 * its own aspects, side, symbol and cause rewrites, each replacing the rule's, so a rule that classes an export
 * of one side and a member of both never classes the other combinations.
 */
export interface ISurfaceRuleAlternative {
  /** The aspects this shape matches. */
  aspects?: readonly SurfaceDifferenceAspect[];
  /** The side this shape matches. */
  side?: SurfaceDifferenceSide;
  /** The symbols this shape matches. */
  symbolPattern?: RegExp;
  /** The rewrites after which this shape's two sides must be equal (see the rule's). */
  causeRewrites?: readonly ISurfaceTextRewrite[];
}
