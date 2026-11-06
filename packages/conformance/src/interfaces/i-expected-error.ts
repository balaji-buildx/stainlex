import type { ErrorKind } from '../enums/error-kind.enum.js';

/**
 * The error a call must end in, matched on `kind`, and on `status` and `requestID` when given.
 */
export interface IExpectedError {
  /** The neutral error kind. */
  kind: ErrorKind;
  /** The response status. */
  status?: number;
  /** The request id the error carries. */
  requestID?: string;
}
