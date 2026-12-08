import type { TestValueKind } from '../enums/test-value-kind.enum.js';

/**
 * A file a test uploads (F15): written as the SDK's own `toFile` over a small text buffer, the
 * reference SDK's test form (`fileTestValueCode`). It holds nothing more, because every file a test
 * sends is the same one.
 */
export interface ITestFileValue {
  /** The discriminant. */
  kind: TestValueKind.file;
}
