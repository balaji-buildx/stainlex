/**
 * One member of an enum (F7).
 */
export interface IEnumMemberModel {
  /** The member's value on the wire. */
  value: string | number | boolean;
  /** Its name from `x-stainless-renameMap`, or `null` when the map does not name it. */
  name: string | null;
  /** Its description from `x-enum-descriptions`, or `null` when there is none. */
  description: string | null;
  /**
   * Its deprecation from `x-stainless-enum-deprecations`: the message; an empty string for `true`,
   * which has no message (UNCONFIRMED, D38: no source says how a bare `true` reads); `null` when it
   * is not deprecated.
   */
  deprecation: string | null;
}
