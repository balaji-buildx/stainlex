import type { ICasingModel } from './i-casing-model.js';

/**
 * Where nested types are being named: the names down to the current owner, the casing, and what a
 * clashing name is reported to (F7).
 */
export interface INestedNamingScope {
  /** The names from the named root type down to the current owner, for example `['Card']`. */
  parentNames: readonly string[];
  /** The SDK's casing. */
  casing: ICasingModel;
  /**
   * Reports a nested name a sibling or an ancestor already has, and the fallback used instead.
   *
   * @param parentNames - the names down to the nested type's owner.
   * @param name - the name it would have had.
   * @param fallback - the name it gets.
   * @param clash - what it clashes with: `a sibling`, `an ancestor` or `a built-in type`.
   */
  reportCollision(
    parentNames: readonly string[],
    name: string,
    fallback: string,
    clash: string,
  ): void;
}
