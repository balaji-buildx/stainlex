import type { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import type { SurfaceDifferenceSide } from '../enums/surface-difference-side.enum.js';
import type { ISurfaceReusedTypeTwin } from './i-surface-reused-type-twin.js';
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
  /**
   * Holds, in place of the plain `causeRewrites` check, when the two sides are equal once the cause
   * rewrites are applied and a qualified name is read bare only where it is the same declaration:
   * the other side reads that name bare, and its qualifier is the row's own namespace or one of
   * its ancestors (review I2). A name both sides qualify must be qualified alike.
   */
  isPathReadingScoped?: boolean;
  /**
   * Holds when the reference reuses a type in place of the row's container (the container, its
   * segment removed, is what a reuse rule's row reads where the reference reads the reused type),
   * and the reused type's member of the same name is a row this same rule classes, with the same
   * difference (ruling ON-32).
   */
  reusedTypeTwin?: ISurfaceReusedTypeTwin;
  /** The rewrites after which this shape's two sides must be equal (see the rule's). */
  causeRewrites?: readonly ISurfaceTextRewrite[];
}
