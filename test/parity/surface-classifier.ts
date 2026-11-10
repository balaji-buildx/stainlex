import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { ISurfaceClassificationRule } from './interfaces/i-surface-classification-rule.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';

/**
 * Gives the last name of a difference's symbol: `Anthropic.Messages.MessageParam#role` gives
 * `MessageParam`.
 *
 * @param symbol - the symbol.
 * @returns its last export-path name.
 */
function readLastName(symbol: string): string {
  return symbol.split('#')[0]?.split('.').pop() ?? symbol;
}

/**
 * Lists the outcome of each condition a rule gives, leaving out the conditions it does not give.
 *
 * @param rule - the rule.
 * @param difference - the difference.
 * @param namesWithoutComponent - the `api.md` names no spec component names.
 * @returns one boolean per given condition.
 */
function evaluateConditions(
  rule: ISurfaceClassificationRule,
  difference: ISurfaceDifference,
  namesWithoutComponent: ReadonlySet<string>,
): boolean[] {
  const { aspects, symbolPattern, modulePattern, valuePattern } = rule;
  const value = difference.reference ?? difference.generated ?? '';
  const conditions: Array<[boolean, () => boolean]> = [
    [aspects !== undefined, (): boolean => aspects?.includes(difference.aspect) === true],
    [symbolPattern !== undefined, (): boolean => symbolPattern?.test(difference.symbol) === true],
    [
      modulePattern !== undefined,
      (): boolean => modulePattern?.test(difference.module ?? '') === true,
    ],
    [valuePattern !== undefined, (): boolean => valuePattern?.test(value) === true],
    [
      rule.isApiMdNameWithoutComponent === true,
      (): boolean => namesWithoutComponent.has(readLastName(difference.symbol)),
    ],
  ];
  return conditions.filter(([isGiven]) => isGiven).map(([, holds]) => holds());
}

/**
 * Says whether a rule matches a difference: it gives at least one condition, and all of them hold.
 *
 * @param rule - the rule.
 * @param difference - the difference.
 * @param namesWithoutComponent - the `api.md` names no spec component names.
 * @returns `true` when it matches.
 */
function isMatchedBy(
  rule: ISurfaceClassificationRule,
  difference: ISurfaceDifference,
  namesWithoutComponent: ReadonlySet<string>,
): boolean {
  const outcomes = evaluateConditions(rule, difference, namesWithoutComponent);
  return outcomes.length > 0 && outcomes.every(Boolean);
}

/**
 * Classes each surface difference by the first rule of a reference's rationale table that matches
 * it (see {@link ISurfaceClassificationRule}).
 *
 * @param differences - the diff's rows.
 * @param rules - the rationale table, in order.
 * @param namesWithoutComponent - the `api.md` names no spec component names.
 * @returns the rows, each with its rule and class, or with `null` for both when no rule matches.
 */
export function classifySurfaceDifferences(
  differences: readonly ISurfaceDifference[],
  rules: readonly ISurfaceClassificationRule[],
  namesWithoutComponent: ReadonlySet<string>,
): IClassifiedSurfaceDifference[] {
  return differences.map((difference) => {
    const rule = rules.find((candidate) =>
      isMatchedBy(candidate, difference, namesWithoutComponent),
    );
    return {
      ...difference,
      ruleId: rule?.id ?? null,
      differenceClass: rule?.differenceClass ?? null,
    };
  });
}
