import type { ErrorKind } from '../enums/error-kind.enum.js';
import type { IValueMatcher } from './i-value-matcher.js';

/**
 * The error a call must end in, matched on `kind`, and on `status`, `requestID` and `message` when
 * given.
 */
export interface IExpectedError {
  /** The neutral error kind. */
  kind: ErrorKind;
  /** The response status. */
  status?: number;
  /** The request id the error carries. */
  requestID?: string;
  /**
   * A check on the error's message (M2a client task 27), such as `{ pattern: ACME_API_KEY }`, run by
   * the {@link IValueMatcher} rules over the one message. `sameAs` names a recorded request, which
   * has no message, so the schema refuses it here.
   */
  message?: IValueMatcher;
}
