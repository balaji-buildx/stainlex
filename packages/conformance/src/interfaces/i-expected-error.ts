import type { ErrorKind } from '../enums/error-kind.enum.js';
import type { IValueMatcher } from './i-value-matcher.js';

/**
 * The error a call must end in, matched on `kind`, and on `status`, `requestID`, `errorClass` and
 * `message` when given.
 */
export interface IExpectedError {
  /** The neutral error kind. */
  kind: ErrorKind;
  /** The response status. */
  status?: number;
  /** The request id the error carries. */
  requestID?: string;
  /**
   * The neutral key of the status error's class (M2a task 31, F16 contract 1): `bad_request`,
   * `authentication`, `permission_denied`, `not_found`, `conflict`, `unprocessable_entity`,
   * `rate_limit`, `internal_server`, or `api` for a status with no class of its own. Each target's
   * driver maps its own class names to these keys, so the status-to-class mapping is checked across
   * targets while the class names themselves stay shape (F20 policy rule 5).
   */
  errorClass?: string;
  /**
   * A check on the error's message (M2a client task 27), such as `{ pattern: ACME_API_KEY }`, run by
   * the {@link IValueMatcher} rules over the one message. `sameAs` names a recorded request, which
   * has no message, so the schema refuses it here.
   */
  message?: IValueMatcher;
}
