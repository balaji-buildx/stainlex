import type { ErrorKind } from '../error-kind';

/**
 * The error a call ended in, classified by the driver.
 *
 * @remarks
 * Mirrors `IDriverError` in `@stainlex/conformance` (see `i-json-value.ts`). `status`, `requestID`
 * and `errorClass` are always present, `null` when the error carries none, because the report schema requires them.
 */
export interface IDriverError {
  /** The neutral error kind, from the error's prototype chain. */
  kind: ErrorKind;
  /** The SDK's class name, reported for diagnosis only and never compared. */
  className: string;
  /** The error's message. */
  message: string;
  /** The response status, or `null` when the error carries none. */
  status: number | null;
  /** The error's own request id, or `null` when it carries none. */
  requestID: string | null;
  /**
   * The neutral key of the status error's class (M2a task 31, F16 contract 1), such as `not_found` for
   * a 404, or `api` for a status with no class of its own; `null` for an error that is not a status
   * error. A key, not the target's class name, so it is compared.
   */
  errorClass: string | null;
}
