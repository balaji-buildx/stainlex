import type { ITestField } from './i-test-field.js';

/**
 * The fields a test value fills, as `FieldSelectionService` decides them.
 *
 * @typeParam TField - the kind of field selected: a property, or a params object's field.
 */
export interface ITestFieldSelection<TField extends ITestField> {
  /** The fields to fill, in the order given. */
  fields: TField[];
  /**
   * Why no selection satisfies the object's keyword rules, worded to follow `is` (`a value whose
   * required names …`), or `null` when the selection does.
   */
  refusal: string | null;
}
