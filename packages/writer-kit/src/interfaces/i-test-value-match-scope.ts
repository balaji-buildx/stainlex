import type { ITestValueTypeReader } from '../ports/test-value-type-reader.port.js';

/** What `TestValueMatchService` judges a value in, besides the value and the type (T8b). */
export interface ITestValueMatchScope {
  /** Reads the types where the value is written, which names the declared models. */
  typeReader: ITestValueTypeReader;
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
  /**
   * Whether an object may hold only the keys the target's type writes, as the excess-property
   * check of an object literal requires: no property the position leaves out (a `readOnly` one in a
   * request, `ITestValueTypeReader.isPropertyWritten`) and no key an object of its own properties
   * alone declares without typed extra properties. The mock accepts both, so only a spec example,
   * written as it is, is judged with `true` (M2c task 138); a derived value never holds such a key.
   * It holds for Python as for TypeScript (task 474): a test's dict is passed to a params
   * `TypedDict`, which declares neither key, and the generated `[tool.pyright]` (strict, `tests`
   * not excluded, as `I pyproject.toml:141-159@12b6674`) checks the tests. Python writes no object
   * of properties plus a typed map, so the index-signature half never differs.
   */
  isExcessPropertyRefused: boolean;
  /**
   * Whether a string's format is judged by its exact rule (`exactFormatPatterns`), as the mock
   * checks it, rather than by its loose shape, which only ever refuses a value the mock refuses. Only
   * a spec example, which must be one the mock accepts, is judged with `true` (M2c task 138).
   */
  isFormatExact: boolean;
}
