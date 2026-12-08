import type { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import type { SurfaceDifferenceClass } from '../enums/surface-difference-class.enum.js';
import type { SurfaceDifferenceSide } from '../enums/surface-difference-side.enum.js';
import type { ISurfaceRuleAlternative } from './i-surface-rule-alternative.js';
import type { ISurfaceReusedTypeTwin } from './i-surface-reused-type-twin.js';
import type { ISurfaceTextRewrite } from './i-surface-text-rewrite.js';

/**
 * One entry of a reference's committed rationale table: which surface differences it classes, as
 * what, why, and who owns them. A difference takes the first rule that matches it; a difference no
 * rule matches is unclassified and fails the surface diff case.
 *
 * @remarks
 * Every condition given must hold. A rule with no condition matches nothing, so a rule can never
 * class every row by accident.
 */
export interface ISurfaceClassificationRule {
  /** A stable name, quoted in the committed difference list. */
  id: string;
  /** The class the rule gives. */
  differenceClass: SurfaceDifferenceClass;
  /** Why the rows it matches have that class, with the source that says so. */
  reason: string;
  /** Who removes the rows: a task, a feature or a phase. */
  owner: string;
  /** The aspects it matches; any aspect when absent. */
  aspects?: readonly SurfaceDifferenceAspect[];
  /** Matches the difference's symbol. */
  symbolPattern?: RegExp;
  /** Matches the module the reference (else the generated SDK) declares the symbol in. */
  modulePattern?: RegExp;
  /** Matches the reference's value, else the generated value. */
  valuePattern?: RegExp;
  /**
   * Matches the generated value only; a difference with none does not match. It lets a rule claim a
   * row only while the generated side still shows its cause, so the row moves on to the next rule once
   * that cause is fixed.
   */
  generatedValuePattern?: RegExp;
  /**
   * Matches the side whose value the difference holds: a symbol only the reference has, only the
   * generated SDK has, or both have with different values. Any side when absent.
   */
  side?: SurfaceDifferenceSide;
  /**
   * Matches a name only the real Stainless config gives: the row is absent on the generated side,
   * its last name is one the reference's `api.md` lists but no spec component names (the M1 surface
   * cases' `needsRealConfig`), and the generated SDK exports that name nowhere.
   */
  isApiMdNameWithoutComponent?: boolean;
  /**
   * Holds when both sides have a value and the two are equal once each rewrite has been applied to
   * both in order: the rule's cause is the whole difference, so any other difference (a dropped
   * argument, a changed type) falls through to a later rule.
   */
  causeRewrites?: readonly ISurfaceTextRewrite[];
  /**
   * The rule's measured shapes: it matches when its own conditions and those of at least one
   * alternative hold, each alternative's aspects, side and symbol replacing the rule's.
   */
  alternatives?: readonly ISurfaceRuleAlternative[];
  /**
   * Holds when the row is a generated-only export that is an undeclared-component copy, or a type
   * nested in one: a holder member's generated type names it exactly where the reference names a
   * type only the real config declares (`listUndeclaredComponentCopies`, ruling OM-11).
   */
  isUndeclaredComponentCopy?: boolean;
  /**
   * Holds when the row is a holder of undeclared-component copies: a member whose two texts differ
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
  /**
   * Holds when a `type` row's two sides list as many top-level union members, so a dropped variant
   * falls through; any other aspect holds.
   */
  hasEqualVariantCount?: boolean;
}
