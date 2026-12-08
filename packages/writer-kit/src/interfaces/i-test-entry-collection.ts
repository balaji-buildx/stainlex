import type { ITestAmbiguousValue } from './i-test-ambiguous-value.js';
import type { ITestOmittedValue } from './i-test-omitted-value.js';
import type { ITestValueEntry } from './i-test-value-entry.js';

/**
 * The entries an object's test value collects, by wire name, and the ambiguous marks of the parts
 * merged into them (U1, D3 I1), so a mark is not lost when a part's entries are merged by key.
 */
export interface ITestEntryCollection {
  /** The entries, by wire name, in the order they are written. */
  entries: Map<string, ITestValueEntry>;
  /**
   * The marks of the parts whose value was ambiguous, in the order merged: a union an object
   * composes, a part no object can merge, or a composed declared model's own.
   */
  marks: ITestAmbiguousValue[];
  /**
   * The values with no valid derivation the object or its parts gave instead of entries, in the
   * order met (T11, D4; ruling D2-c): the object takes the first.
   */
  omissions: ITestOmittedValue[];
}
