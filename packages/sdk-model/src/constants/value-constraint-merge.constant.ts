import type { IValueConstraintsModel } from '../interfaces/i-value-constraints-model.js';

/** Whether a lower bound is stricter than another: larger, or as large and exclusive. */
const isStricterMinimum = (
  candidate: IValueConstraintsModel,
  current: IValueConstraintsModel,
): boolean =>
  (candidate.minimum ?? 0) > (current.minimum ?? 0) ||
  (candidate.minimum === current.minimum &&
    candidate.isMinimumExclusive &&
    !current.isMinimumExclusive);

/** Whether an upper bound is stricter than another: smaller, or as small and exclusive. */
const isStricterMaximum = (
  candidate: IValueConstraintsModel,
  current: IValueConstraintsModel,
): boolean =>
  (candidate.maximum ?? 0) < (current.maximum ?? 0) ||
  (candidate.maximum === current.maximum &&
    candidate.isMaximumExclusive &&
    !current.isMaximumExclusive);

/** Picks the strictest of the stated values with `pick`, or `null` when none is stated. */
const pickStated = (
  values: ReadonlyArray<number | null>,
  pick: (...stated: number[]) => number,
): number | null => {
  const stated = values.flatMap((value) => (value === null ? [] : [value]));
  return stated.length === 0 ? null : pick(...stated);
};

/** The bounds of constraints that state none. */
const unbounded: IValueConstraintsModel = {
  minimum: null,
  maximum: null,
  isMinimumExclusive: false,
  isMaximumExclusive: false,
  minLength: null,
  maxLength: null,
  pattern: null,
};

/** Picks the constraint whose bound of `key` is the strictest, the first at a full tie; `null` when none states it. */
const pickStrictest = (
  constraints: readonly IValueConstraintsModel[],
  key: 'minimum' | 'maximum',
  isStricter: (candidate: IValueConstraintsModel, current: IValueConstraintsModel) => boolean,
): IValueConstraintsModel | null =>
  constraints
    .filter((constraint) => constraint[key] !== null)
    .reduce<IValueConstraintsModel | null>(
      (best, constraint) => (best === null || isStricter(constraint, best) ? constraint : best),
      null,
    );

/**
 * Merges value constraints so one value satisfies each of them (F35, D41): the larger minimum (at a
 * tie, the exclusive one; at a full tie, the first), the smaller maximum (likewise), the larger
 * `minLength` and the smaller `maxLength`. The pattern is the caller's: two patterns cannot be merged
 * into one, and each caller has its own policy for them.
 *
 * @param constraints - the constraints, in spec order.
 * @param pattern - the pattern the merged constraints carry, as the caller resolved it.
 * @returns the merged constraints, or `null` for an empty list.
 * @remarks
 * stainlex's own rule, UNCONFIRMED against Stainless (D41). The one copy of the strictest-wins rule:
 * the SDK model applies it to the keywords beside a lone `allOf` entry, and the TypeScript target to
 * an `allOf` of scalars.
 */
export const mergeStrictestConstraints = (
  constraints: readonly IValueConstraintsModel[],
  pattern: string | null,
): IValueConstraintsModel | null => {
  if (constraints.length === 0) {
    return null;
  }
  const lower = pickStrictest(constraints, 'minimum', isStricterMinimum) ?? unbounded;
  const upper = pickStrictest(constraints, 'maximum', isStricterMaximum) ?? unbounded;
  return {
    minimum: lower.minimum,
    isMinimumExclusive: lower.isMinimumExclusive,
    maximum: upper.maximum,
    isMaximumExclusive: upper.isMaximumExclusive,
    minLength: pickStated(
      constraints.map(({ minLength }) => minLength),
      Math.max,
    ),
    maxLength: pickStated(
      constraints.map(({ maxLength }) => maxLength),
      Math.min,
    ),
    pattern,
  };
};
