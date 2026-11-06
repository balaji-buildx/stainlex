import type { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { TestValue } from './i-test-value.js';

/**
 * A union's value that no candidate makes match one variant alone, though the union is a `oneOf`
 * (U1, T8b): written as `value`, and marked so a later step can leave the property out, or skip the
 * test when the value is required, with `Test/ValueOmitted` (D4).
 *
 * @remarks
 * The mark rides in the value, not in the findings, because a test is written with no findings
 * collected: the finder and the writer both see it. It is never a refusal, so it never blocks a
 * target. Whether Stainless's mock (Steady) rejects such a value is UNCONFIRMED; Prism does.
 */
export interface ITestAmbiguousValue {
  /** The discriminant. */
  kind: TestValueKind.ambiguous;
  /** The value written: the one the union takes when it is not exclusive. */
  value: TestValue;
  /** The property or parameter the union's value is for. */
  name: string;
  /**
   * The variants `value` may match, by `IUnionVariantModel.name`, in spec order: the matcher says
   * "may" for what it cannot judge (an unknown format, a nested `oneOf`, a pattern that does not
   * compile), so the mark means "not proven exclusive" (D3 m9).
   */
  variantNames: readonly string[];
  /** What the value is for, as the findings name it (a parameter, a model), or `null` when none are collected. */
  subject: string | null;
  /** The spec node the findings locate, or `null`. */
  specPointer: string | null;
}
