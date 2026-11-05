import type { IRequiredAlternativesModel } from './i-required-alternatives-model.js';

/**
 * The keywords of an object schema that constrain its properties as a whole, beyond each one's type
 * (T2, T4, T5, T6), read from the schema and the `allOf` entries merged into it.
 *
 * @remarks
 * Carried so a target can derive a test value the server accepts (F35, D41). A writer's types do not
 * change with them.
 */
export interface IObjectConstraintsModel {
  /** `minProperties`, the strictest of the merged schemas', or `null` when none states it. */
  minProperties: number | null;
  /** `maxProperties`, the strictest of the merged schemas', or `null` when none states it. */
  maxProperties: number | null;
  /**
   * The `required` names no property of the schema declares, in any `allOf`, `oneOf` or `anyOf`
   * entry, in spec order: no value that type-checks can hold them (T2).
   */
  undeclaredRequired: readonly string[];
  /** Each `oneOf` or `anyOf` whose entries only list `required` names, in spec order (T5). */
  requiredAlternatives: readonly IRequiredAlternativesModel[];
  /**
   * The property sets a `not: {required: [...]}` forbids from all being present at once, in spec
   * order (T6).
   */
  forbiddenSets: ReadonlyArray<readonly string[]>;
  /**
   * The names a `required` beside a lone `allOf` entry or a union requires of the declared model or
   * shared type this object composes, whose one definition every use shares, so a writer requires
   * them of that model's fields here only (T2, I4).
   */
  composedRequired: readonly string[];
}
