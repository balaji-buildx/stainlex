/**
 * A `oneOf` or `anyOf` whose entries only list `required` names (T5): the object needs one of the
 * name sets, such as `to`, `cc` or `bcc`.
 */
export interface IRequiredAlternativesModel {
  /** Each entry's `required` names, in spec order. */
  alternatives: ReadonlyArray<readonly string[]>;
  /** `true` for a `oneOf`: exactly one set may be complete. `false` for an `anyOf`. */
  isExclusive: boolean;
}
