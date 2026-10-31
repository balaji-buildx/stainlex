/**
 * The value constraints of a scalar schema: its numeric bounds, string lengths and pattern (F7).
 *
 * @remarks
 * Carried so a target can derive a test value the server accepts (F35, D41). A 3.0
 * `exclusiveMinimum: true` beside `minimum` and a 3.1 numeric `exclusiveMinimum` both become
 * `minimum` with `isMinimumExclusive`, so a writer reads one form. Each bound is `null` when the
 * schema does not state it.
 */
export interface IValueConstraintsModel {
  /** The lower bound of a number. */
  minimum: number | null;
  /** The upper bound of a number. */
  maximum: number | null;
  /** Whether `minimum` itself is excluded. */
  isMinimumExclusive: boolean;
  /** Whether `maximum` itself is excluded. */
  isMaximumExclusive: boolean;
  /** The shortest a string may be. */
  minLength: number | null;
  /** The longest a string may be. */
  maxLength: number | null;
  /** The regular expression a string must match, as the spec writes it. */
  pattern: string | null;
}
