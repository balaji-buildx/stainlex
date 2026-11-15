import type { IObjectConstraintsModel, TypeReference } from '@stainlex/sdk-model';

import type { TestValueKind } from '../enums/test-value-kind.enum.js';

/**
 * A value with no valid derivation (T11, D4): nothing a test could send satisfies the spec, so the
 * nearest optional entry or parameter that holds it is left out of the test, or, when every holder
 * is required, the test is generated as skipped. Either raises the stainlex-only Warning
 * `Test/ValueOmitted` (F35).
 *
 * @remarks
 * Like `ITestAmbiguousValue`, it rides in the value, not in the findings, because a test is written
 * with no findings collected: the finder and the writer reach the same omission. It is never
 * written: `TestValueOmissionService.pruneValue` takes it out first. A stainlex rule, UNCONFIRMED
 * against Stainless.
 */
export interface ITestOmittedValue {
  /** The discriminant. */
  kind: TestValueKind.omitted;
  /** The property or parameter the value is for. */
  name: string;
  /** Why no value is derived, as a noun phrase: `name` is `reason`. */
  reason: string;
  /** What the value is for, as the findings name it, or `null` when none are collected. */
  subject: string | null;
  /** The spec node the findings locate, or `null`. */
  specPointer: string | null;
  /**
   * What the value was derived from, by identity, when the omission names one: the object keywords
   * whose selection refused it (`FieldSelectionService.applyConstraints`), or the type of a property
   * with no finite value (`TestValueFindingService.toPropertyValue`); absent otherwise. A type reader
   * that rewrote the object or the type can tell its own cause from a spec's that reads the same
   * (Python's `rewordCause`, task 431). It is never written.
   */
  source?: IObjectConstraintsModel | TypeReference;
}
