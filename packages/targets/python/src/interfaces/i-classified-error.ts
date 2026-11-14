/** What the conformance driver script prints for one error. */
export interface IClassifiedError {
  /** The error's kind. */
  kind: string;
  /** The error's `errorClass`, `null` for an unclassed error. */
  errorClass: string | null;
  /** The error's status, `null` when it has none. */
  status: number | null;
}
