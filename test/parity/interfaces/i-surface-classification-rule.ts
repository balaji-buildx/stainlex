import type { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import type { SurfaceDifferenceClass } from '../enums/surface-difference-class.enum.js';
import type { SurfaceDifferenceSide } from '../enums/surface-difference-side.enum.js';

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
}
