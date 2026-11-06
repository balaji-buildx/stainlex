import type { TestValue } from './i-test-value.js';

/** One key of an object test value (T8a). */
export interface ITestValueEntry {
  /** The key as the wire carries it; the writer cases it as a property key. */
  wireName: string;
  /** The value. */
  value: TestValue;
  /**
   * Whether the entry is an optional property, other than a discriminator, of a value whose test
   * fills optional properties, so the value with only its required entries leaves it out (T8b). No
   * entry of a test that fills required properties only is: an optional one there is one the
   * object's keywords call for.
   */
  isOptional: boolean;
}
