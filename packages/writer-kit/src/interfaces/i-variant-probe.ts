import type { TestValue } from './i-test-value.js';
import type { IUnwritableShape } from './i-unwritable-shape.js';

/**
 * What deriving one union option against a scratch findings collector gave, kept so the option is
 * never derived twice (m6).
 */
export interface IVariantProbe {
  /** The value, or `null` when the option has none. */
  value: TestValue | null;
  /** The shapes the option recorded, in order, to replay when it is chosen. */
  shapes: readonly IUnwritableShape[];
  /** Whether a shape is a `testValue` refusal, which makes a union skip the option. */
  isRefused: boolean;
}
