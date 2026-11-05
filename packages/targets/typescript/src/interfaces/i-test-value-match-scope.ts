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
}
