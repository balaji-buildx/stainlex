import type { ErrorKind } from '../enums/error-kind.enum.js';

/**
 * The error a call ended in, classified by the driver.
 */
export interface IDriverError {
  /** The neutral error kind, from the error's prototype chain. */
  kind: ErrorKind;
  /** The target's class name, reported for diagnosis only: it is shape and never compared (F20 policy rule 5). */
  className: string;
  /** The error's message. */
  message: string;
  /** The response status, or `null` when the error carries none. */
  status: number | null;
  /** The error's own request id, or `null` when it carries none. */
  requestID: string | null;
}
