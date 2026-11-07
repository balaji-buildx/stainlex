import type { ITypeScope } from './i-type-scope.js';

/** What `TestValueMatchService` judges a value in, besides the value and the type (T8b). */
export interface ITestValueMatchScope {
  /** Where the value is written, which names the declared models. */
  typeScope: ITypeScope;
  /**
   * The models entered on the way without the value going deeper, which a model met again is judged
   * to match, so a model that composes itself ends.
   */
  enteredModels: readonly string[];
  /**
   * Whether the value is a path, query, header or cookie parameter, which the mock receives as text
   * and coerces to each type before validating (D3 I2).
   */
  isCoerced: boolean;
  /**
   * Whether a `oneOf` is matched only by a value that matches exactly one of its variants, as the
   * mock requires; `false` reads it as an `anyOf`, as the candidates of a derived value are judged,
   * so a value is never refused for a nested `oneOf` it only might break (T8b). A spec example is
   * judged with `true` (M2c task 123).
   */
  isOneOfExclusive: boolean;
}
