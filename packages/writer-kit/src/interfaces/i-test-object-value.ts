import type { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { ITestValueEntry } from './i-test-value-entry.js';

/** An object test value: its entries, each key once, in the order they are written (T8a). */
export interface ITestObjectValue {
  /** The discriminant. */
  kind: TestValueKind.object;
  /** The entries. */
  entries: readonly ITestValueEntry[];
}
