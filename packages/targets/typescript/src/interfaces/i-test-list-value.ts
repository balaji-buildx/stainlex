import type { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { TestValue } from './i-test-value.js';

/** A list test value: its items, in the order they are written (T8a). */
export interface ITestListValue {
  /** The discriminant. */
  kind: TestValueKind.list;
  /** The items. */
  items: readonly TestValue[];
}
