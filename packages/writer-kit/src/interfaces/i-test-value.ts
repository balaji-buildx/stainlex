import type { ITestAmbiguousValue } from './i-test-ambiguous-value.js';
import type { ITestFileValue } from './i-test-file-value.js';
import type { ITestListValue } from './i-test-list-value.js';
import type { ITestObjectValue } from './i-test-object-value.js';
import type { ITestOmittedValue } from './i-test-omitted-value.js';
import type { ITestScalarValue } from './i-test-scalar-value.js';

/**
 * A value a generated test sends, as structured JSON (T8a): built from the types first and written in
 * the target's language last (TypeScript's `TestValueService.renderValue`), so a value can be matched
 * against a union's variants before it is chosen (T8b).
 *
 * @remarks
 * Target-local rather than `@stainlex/config`'s `JsonValue`, which a target may not import. An object
 * keeps its entries as an ordered list, not as a plain object, which would move integer-like keys
 * (`"1"`, `"200"`) ahead of the others and change the written order (P3).
 */
export type TestValue =
  | ITestScalarValue
  | ITestFileValue
  | ITestListValue
  | ITestObjectValue
  | ITestAmbiguousValue
  | ITestOmittedValue;
