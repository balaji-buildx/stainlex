/**
 * A request target split at its first `?`, both halves exactly as sent (unconfirmed name).
 */
export interface IRequestTarget {
  /** The pathname. */
  path: string;
  /** Everything after the first `?`, or an empty string when there is none. */
  rawQuery: string;
}
