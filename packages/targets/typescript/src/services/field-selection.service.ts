import type { ITestField } from '../interfaces/i-test-field.js';
import type { ITestFieldSelection } from '../interfaces/i-test-field-selection.js';

/**
 * Decides which fields of an object a generated test fills (F35): the rules about an object's
 * entries as a whole, kept apart from the values each field takes.
 *
 * @remarks
 * Stateless, and a fixed function of the fields and the flags it is given, in the order given (P3).
 * Every rule here is stainlex's own, UNCONFIRMED against Stainless (D41): no source states how
 * Stainless picks the fields of a generated test's value.
 */
export class FieldSelectionService {
  /**
   * Selects the fields a test fills: the required ones and the discriminator, and every other one
   * when the test fills optional fields, except a `readOnly` one, which a request does not send
   * (T3).
   *
   * @param fields - the object's fields, in spec order.
   * @param includesOptional - whether the test fills optional fields.
   * @param discriminatorName - the wire name of the discriminator property set on the object, or
   *   `null`.
   * @returns the fields to fill, in the order given, and no refusal.
   */
  selectFields<TField extends ITestField>(
    fields: readonly TField[],
    includesOptional: boolean,
    discriminatorName: string | null,
  ): ITestFieldSelection<TField> {
    return {
      fields: fields.filter(
        (field) =>
          field.isRequired ||
          field.wireName === discriminatorName ||
          (includesOptional && !field.isReadOnly),
      ),
      refusal: null,
    };
  }
}
