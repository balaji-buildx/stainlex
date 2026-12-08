import type { TestValueKind } from '../enums/test-value-kind.enum.js';

/** A scalar test value: a string, a number, a boolean or `null` (T8a). */
export interface ITestScalarValue {
  /** The discriminant. */
  kind: TestValueKind.scalar;
  /** The value as JSON holds it. */
  value: string | number | boolean | null;
}
