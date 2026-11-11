import type { ISdkSurface } from '@stainlex/surface';

import { SurfaceDifferenceSide } from './enums/surface-difference-side.enum.js';
import { SurfaceClassesUnsettledException } from './exceptions/surface-classes-unsettled.exception.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { IRuleCondition } from './interfaces/i-rule-condition.js';
import type { ISurfaceClassificationContext } from './interfaces/i-surface-classification-context.js';
import type { ISurfaceClassificationRule } from './interfaces/i-surface-classification-rule.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import {
  hasEqualVariantCount,
  isClassedLikeReusedTypeMember,
  isClassedLikeTwin,
  isSameOnceRewritten,
  isSameOnceRewrittenInScope,
  toRowKey,
} from './surface-rule-conditions.ts';
import {
  isUndeclaredComponentCopy,
  isUndeclaredComponentHolder,
} from './undeclared-component-copies.ts';

/**
 * Indexes a surface's export paths, lower-cased, by the declaration each reaches, so re-exports of
 * one declaration read alike (review R1).
 *
 * @param surface - the surface.
 * @returns each lower-cased export path's `<declaredIn>#<declaredName>`.
 */
export function indexDeclarationsByPath(surface: ISdkSurface): ReadonlyMap<string, string> {
  return new Map(
    surface.exports.map((entry) => [
      entry.path.toLowerCase(),
      `${entry.declaredIn ?? ''}#${entry.declaredName}`,
    ]),
  );
}

/**
 * Gives the last name of a symbol: `Anthropic.Messages.MessageParam#role` gives `MessageParam`.
 *
 * @param symbol - the symbol, or an export path.
 * @returns its last export-path name.
 */
function readLastName(symbol: string): string {
  return symbol.split('#')[0]?.split('.').pop() ?? symbol;
}

/**
 * Lists the last names a surface exports anywhere, for {@link ISurfaceClassificationContext}.
 *
 * @param surface - the surface.
 * @returns the last name of every export path.
 */
export function listExportedNames(surface: ISdkSurface): ReadonlySet<string> {
  return new Set(surface.exports.map((entry) => readLastName(entry.path)));
}

/**
 * Says whether a difference is a reference name only the real config gives: absent from the
 * generated side, an `api.md` name no spec component names, and a name the generated SDK exports
 * nowhere. A name the generated SDK has elsewhere (a nested per-use copy) is a naming difference, not
 * a config input.
 *
 * @param difference - the difference.
 * @param context - the name sets.
 * @returns `true` for such a name.
 */
function isNameOnlyTheRealConfigGives(
  difference: ISurfaceDifference,
  context: ISurfaceClassificationContext,
): boolean {
  const lastName = readLastName(difference.symbol);
  return (
    difference.generated === null &&
    context.namesWithoutComponent.has(lastName) &&
    !context.generatedNames.has(lastName)
  );
}

/**
 * Reads which side of a difference holds a value.
 *
 * @param difference - the difference.
 * @returns `referenceOnly` or `generatedOnly` when one side has no value, else `both`.
 */
function readSide({ reference, generated }: ISurfaceDifference): SurfaceDifferenceSide {
  if (generated === null) {
    return SurfaceDifferenceSide.referenceOnly;
  }
  return reference === null ? SurfaceDifferenceSide.generatedOnly : SurfaceDifferenceSide.both;
}

/**
 * Lists the outcome of each condition a rule gives, leaving out the conditions it does not give.
 *
 * @param rule - the rule.
 * @param difference - the difference.
 * @param context - the name sets the `api.md` condition reads.
 * @param classedRows - the run's rows as classed without twin conditions; empty in that pass.
 * @returns one boolean per given condition.
 */
function evaluateConditions(
  rule: ISurfaceClassificationRule,
  difference: ISurfaceDifference,
  context: ISurfaceClassificationContext,
  classedRows: ReadonlyMap<string, IClassifiedSurfaceDifference>,
): boolean[] {
  const { aspects, symbolPattern, modulePattern, valuePattern } = rule;
  const value = difference.reference ?? difference.generated ?? '';
  const conditions: IRuleCondition[] = [
    {
      isGiven: aspects !== undefined,
      holds: (): boolean => aspects?.includes(difference.aspect) === true,
    },
    {
      isGiven: symbolPattern !== undefined,
      holds: (): boolean => symbolPattern?.test(difference.symbol) === true,
    },
    {
      isGiven: modulePattern !== undefined,
      holds: (): boolean => modulePattern?.test(difference.module ?? '') === true,
    },
    {
      isGiven: valuePattern !== undefined,
      holds: (): boolean => valuePattern?.test(value) === true,
    },
    {
      isGiven: rule.generatedValuePattern !== undefined,
      holds: (): boolean =>
        difference.generated !== null &&
        rule.generatedValuePattern?.test(difference.generated) === true,
    },
    {
      isGiven: rule.side !== undefined,
      holds: (): boolean => rule.side === readSide(difference),
    },
    {
      isGiven: rule.isApiMdNameWithoutComponent === true,
      holds: (): boolean => isNameOnlyTheRealConfigGives(difference, context),
    },
    {
      isGiven: rule.causeRewrites !== undefined && rule.isPathReadingScoped !== true,
      holds: (): boolean => isSameOnceRewritten(difference, rule.causeRewrites ?? []),
    },
    {
      isGiven: rule.isPathReadingScoped === true,
      holds: (): boolean =>
        isSameOnceRewrittenInScope(
          difference,
          rule.causeRewrites ?? [],
          context.declarationsByPath,
        ),
    },
    {
      isGiven: rule.hasEqualVariantCount === true,
      holds: (): boolean => hasEqualVariantCount(difference),
    },
    ...listCauseConditions(rule, difference, context, classedRows),
  ];
  return conditions.filter((condition) => condition.isGiven).map((condition) => condition.holds());
}

/**
 * Lists the conditions that find a row's cause outside its own text: the undeclared-component
 * copies and holders (ruling OM-11), and the twin classed by the same rule (ruling ON-30).
 *
 * @param rule - the rule.
 * @param difference - the difference.
 * @param context - the undeclared-component copies.
 * @param classedRows - the run's rows as classed without twin conditions; empty in that pass.
 * @returns the conditions, given or not.
 */
function listCauseConditions(
  rule: ISurfaceClassificationRule,
  difference: ISurfaceDifference,
  context: ISurfaceClassificationContext,
  classedRows: ReadonlyMap<string, IClassifiedSurfaceDifference>,
): IRuleCondition[] {
  return [
    {
      isGiven: rule.isUndeclaredComponentCopy === true,
      holds: (): boolean =>
        isUndeclaredComponentCopy(difference, context.undeclaredComponentCopies),
    },
    {
      isGiven: rule.isUndeclaredComponentHolder === true,
      holds: (): boolean =>
        isUndeclaredComponentHolder(difference, context.undeclaredComponentCopies),
    },
    {
      isGiven: rule.twinWithoutSegment !== undefined,
      holds: (): boolean =>
        isClassedLikeTwin(difference, rule.twinWithoutSegment ?? '', rule.id, classedRows),
    },
    {
      isGiven: rule.reusedTypeTwin !== undefined,
      holds: (): boolean =>
        rule.reusedTypeTwin !== undefined &&
        isClassedLikeReusedTypeMember(difference, rule.reusedTypeTwin, rule.id, classedRows),
    },
  ];
}

/**
 * Says whether a rule matches a difference: it gives at least one condition, and all of them hold.
 * A rule with alternatives matches when, for at least one of them, every condition holds with the
 * alternative's aspects, side and symbol in place of the rule's.
 *
 * @param rule - the rule.
 * @param difference - the difference.
 * @param context - the name sets the `api.md` and cause conditions read.
 * @param classedRows - the run's rows as classed without twin conditions; empty in that pass.
 * @returns `true` when it matches.
 */
function isMatchedBy(
  rule: ISurfaceClassificationRule,
  difference: ISurfaceDifference,
  context: ISurfaceClassificationContext,
  classedRows: ReadonlyMap<string, IClassifiedSurfaceDifference>,
): boolean {
  const variants = rule.alternatives?.map((alternative) => ({ ...rule, ...alternative })) ?? [rule];
  return variants.some((variant) => {
    const outcomes = evaluateConditions(variant, difference, context, classedRows);
    return outcomes.length > 0 && outcomes.every(Boolean);
  });
}

/**
 * Classes each surface difference by the first rule of a reference's rationale table that matches
 * it (see {@link ISurfaceClassificationRule}).
 *
 * @param differences - the diff's rows.
 * @param rules - the rationale table, in order.
 * @param context - the name sets the `api.md` condition reads.
 * @returns the rows, each with its rule and class, or with `null` for both when no rule matches.
 * @remarks
 * Passes repeat until no row's class changes: the first classes every row with no twin condition
 * holding, and each later pass reads a twin's class from the pass before, so a row borrows its
 * twin's final class and never its own (review M1). The passes are bounded by the rule count.
 * @throws SurfaceClassesUnsettledException when a class still changes at the bound (review R3).
 */
export function classifySurfaceDifferences(
  differences: readonly ISurfaceDifference[],
  rules: readonly ISurfaceClassificationRule[],
  context: ISurfaceClassificationContext,
): IClassifiedSurfaceDifference[] {
  const classify = (
    classedRows: ReadonlyMap<string, IClassifiedSurfaceDifference>,
  ): IClassifiedSurfaceDifference[] =>
    differences.map((difference) => {
      const rule = rules.find((candidate) =>
        isMatchedBy(candidate, difference, context, classedRows),
      );
      return {
        ...difference,
        ruleId: rule?.id ?? null,
        differenceClass: rule?.differenceClass ?? null,
      };
    });
  let classed = classify(new Map());
  for (let pass = 1; pass <= rules.length; pass += 1) {
    const next = classify(new Map(classed.map((row) => [toRowKey(row.symbol, row.aspect), row])));
    const unsettled = next.filter((row, index) => row.ruleId !== classed[index]?.ruleId);
    classed = next;
    if (unsettled.length === 0) {
      return classed;
    }
    if (pass === rules.length) {
      throw new SurfaceClassesUnsettledException(
        pass + 1,
        unsettled.map(({ symbol }) => symbol),
      );
    }
  }
  return classed;
}
