/**
 * One field a test value may fill: an object's property or a params object's field, as
 * `FieldSelectionService` reads it.
 */
export interface ITestField {
  /** The field's name on the wire, which the object's keyword rules name. */
  wireName: string;
  /** Whether the type requires it, so every test fills it. */
  isRequired: boolean;
  /** Whether the server sets it (`readOnly`), so a request leaves it out when it may (T3). */
  isReadOnly: boolean;
}
