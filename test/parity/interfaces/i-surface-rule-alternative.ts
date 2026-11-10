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
  /**
   * Holds, as the rule's does, when the row is a generated-only export that is an undeclared-component copy, or a type
   * nested in one: a holder member's generated type names it exactly where the reference names a
   * type only the real config declares (`listUndeclaredComponentCopies`, ruling OM-11).
   */
  isUndeclaredComponentCopy?: boolean;
  /**
   * Holds, as the rule's does, when the row is a holder of undeclared-component copies: a member whose two texts differ
   * by copies alone, or a type that gains a namespace for a copy declared directly under it.
   */
  isUndeclaredComponentHolder?: boolean;
  /**
   * Holds when the row's twin, the same symbol with this namespace segment removed (`Beta`), is
   * classed by this same rule in the same run, and the two rows differ alike once the segment is
   * removed from both: the cause was measured on the twin, and the row carries the same difference.
   */
  twinWithoutSegment?: string;
  /** The rewrites after which this shape's two sides must be equal (see the rule's). */
  causeRewrites?: readonly ISurfaceTextRewrite[];
}
