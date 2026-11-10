import { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import { ParameterPassing } from '../enums/parameter-passing.enum.js';
import { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import type { ISurfaceChange } from '../interfaces/i-surface-change.js';
import type { ISurfaceParameter } from '../interfaces/i-surface-parameter.js';
import type { ISurfaceSymbol } from '../interfaces/i-surface-symbol.js';
import type { ICompatibilityRules } from '../ports/compatibility-rules.port.js';

/** The verdicts from the mildest to the worst; a change with several facts takes the worst. */
const verdictsByRank = [
  CompatibilityVerdict.neutral,
  CompatibilityVerdict.additive,
  CompatibilityVerdict.breaking,
];

/**
 * Takes the worst of several verdicts.
 *
 * @param verdicts - the verdicts of one change's facts.
 * @returns the worst; `neutral` for none.
 */
function takeWorst(verdicts: readonly CompatibilityVerdict[]): CompatibilityVerdict {
  const worstRank = Math.max(0, ...verdicts.map((verdict) => verdictsByRank.indexOf(verdict)));
  return verdictsByRank[worstRank] ?? CompatibilityVerdict.breaking;
}

/**
 * Judges a flag that makes a symbol less reachable when set (type-only, protected).
 *
 * @param before - the flag in the base.
 * @param after - the flag in the head.
 * @returns `breaking` when the head sets it, `additive` when the head clears it, else `neutral`.
 */
function judgeRestriction(before: boolean, after: boolean): CompatibilityVerdict {
  if (before === after) {
    return CompatibilityVerdict.neutral;
  }
  return after ? CompatibilityVerdict.breaking : CompatibilityVerdict.additive;
}

/**
 * Judges one parameter present on both sides. A TypeScript parameter is passed by position, so its
 * name is not surface and a rename is `neutral`.
 *
 * @param before - the base's parameter.
 * @param after - the head's parameter at the same position.
 * @returns `breaking` for another type or passing, or an optional made required; `additive` for a
 *   required one made optional; else `neutral`.
 */
function judgeParameter(before: ISurfaceParameter, after: ISurfaceParameter): CompatibilityVerdict {
  if (before.passing !== after.passing || before.typeText !== after.typeText) {
    return CompatibilityVerdict.breaking;
  }
  if (before.isOptional === after.isOptional) {
    return CompatibilityVerdict.neutral;
  }
  return before.isOptional ? CompatibilityVerdict.breaking : CompatibilityVerdict.additive;
}

/**
 * Judges a parameter the head added after the base's last one: a caller that omits it still compiles
 * only when it is optional or a rest parameter.
 *
 * @param added - the added parameter.
 * @returns `additive` for an optional or rest parameter, else `breaking`.
 */
function judgeAddedParameter(added: ISurfaceParameter): CompatibilityVerdict {
  const isOmittable = added.isOptional || added.passing === ParameterPassing.rest;
  return isOmittable ? CompatibilityVerdict.additive : CompatibilityVerdict.breaking;
}

/**
 * Judges a callable with one signature on each side, parameter by position: a parameter the head no
 * longer has, or another return type, is `breaking`.
 *
 * @param before - the base's callable.
 * @param after - the head's.
 * @returns the worst verdict of the return type, the shared positions and the added parameters.
 */
function judgeSignature(before: ISurfaceSymbol, after: ISurfaceSymbol): CompatibilityVerdict {
  const shared = Math.min(before.parameters.length, after.parameters.length);
  return takeWorst([
    before.returnTypeText === after.returnTypeText
      ? CompatibilityVerdict.neutral
      : CompatibilityVerdict.breaking,
    before.parameters.length > shared
      ? CompatibilityVerdict.breaking
      : CompatibilityVerdict.neutral,
    ...before.parameters
      .slice(0, shared)
      .map((parameter, index) => judgeParameter(parameter, after.parameters[index] ?? parameter)),
    ...after.parameters.slice(shared).map(judgeAddedParameter),
  ]);
}

/**
 * Judges a change of a symbol's type: a callable with one signature on each side is judged parameter
 * by parameter, anything else by its type text, which any change breaks.
 *
 * @param before - the base's symbol.
 * @param after - the head's.
 * @returns the verdict.
 */
function judgeType(before: ISurfaceSymbol, after: ISurfaceSymbol): CompatibilityVerdict {
  if (before.returnTypeText !== null && after.returnTypeText !== null) {
    return judgeSignature(before, after);
  }
  return before.typeText === after.typeText
    ? CompatibilityVerdict.neutral
    : CompatibilityVerdict.breaking;
}

/**
 * Judges a symbol present on both sides at one path.
 *
 * @param before - the base's symbol.
 * @param after - the head's.
 * @returns `breaking` for another kind or an optional flag that flipped, else the worst of
 *   {@link judgeRestriction} on the type-only and protected flags and {@link judgeType}; `neutral`
 *   when only parameter names differ.
 */
function judgeChanged(before: ISurfaceSymbol, after: ISurfaceSymbol): CompatibilityVerdict {
  if (before.kind !== after.kind || before.isOptional !== after.isOptional) {
    return CompatibilityVerdict.breaking;
  }
  return takeWorst([
    judgeRestriction(before.isTypeOnly, after.isTypeOnly),
    judgeRestriction(before.isProtected, after.isProtected),
    judgeType(before, after),
  ]);
}

/**
 * Judges a symbol the head added. A required property breaks callers when it sits on a request type,
 * and the model cannot tell a request type from a response type, so it is `breaking` (ON-29).
 *
 * @param added - the added symbol.
 * @returns `breaking` for a required property, else `additive`.
 */
function judgeAdded(added: ISurfaceSymbol | null): CompatibilityVerdict {
  const isRequiredProperty = added?.kind === SurfaceSymbolKind.property && !added.isOptional;
  return isRequiredProperty ? CompatibilityVerdict.breaking : CompatibilityVerdict.additive;
}

/**
 * The compatibility rules of the TypeScript target (F41, design section 3.1.3). Callers pass
 * arguments by position, and a compile check of their old code is what Stainless calls breaking.
 *
 * @remarks
 * - `added` is `additive`, except a required property (of a type the base already had: the diff folds
 *   a new type's members into its one change), which is `breaking`; an `ownerMoved` is `neutral`,
 *   since a name that only moves its member listing keeps every member reachable; `removed` and
 *   `renamed` are `breaking`.
 * - `changed` is `breaking` for another kind, another type text, an optional flag that flipped (either
 *   way), a type-only or protected flag set, a parameter dropped, retyped or made required, a new
 *   required parameter, or another return type. It is `additive` for a new optional or rest
 *   parameter, a required parameter made optional, or a flag cleared, and `neutral` for a renamed
 *   parameter.
 *
 * Stainlex-own and UNCONFIRMED against Stainless (controller ruling ON-29): the model records no input
 * or output direction, so each of these leans toward `breaking`, because a missed break costs users
 * and a false positive costs one acknowledgement:
 * - a widened type is `breaking` (a request type may gain a member harmlessly, a response type not);
 * - a required property made optional is `breaking` (a reader may now see `undefined`);
 * - a new required property of an existing type is `breaking` (a request type breaks callers, though
 *   a response type may gain one harmlessly).
 */
export class TypeScriptCompatibilityRules implements ICompatibilityRules {
  readonly target = 'typescript';

  /**
   * Judges one change.
   *
   * @param change - a change of two TypeScript surfaces.
   * @returns what the change means for existing callers.
   */
  judge(change: ISurfaceChange): CompatibilityVerdict {
    if (change.kind === SurfaceChangeKind.added) {
      return judgeAdded(change.head);
    }
    if (change.kind === SurfaceChangeKind.ownerMoved) {
      return CompatibilityVerdict.neutral;
    }
    if (change.kind === SurfaceChangeKind.changed && change.base !== null && change.head !== null) {
      return judgeChanged(change.base, change.head);
    }
    return CompatibilityVerdict.breaking;
  }
}
