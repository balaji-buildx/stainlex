import type { ErrorKind } from '../error-kind';

/**
 * One class-name rule of the error classification: an error with this class in its prototype chain
 * is this kind. Unconfirmed name.
 */
export interface IErrorKindRule {
  /** The SDK error class name. */
  className: string;
  /** The kind it means. */
  kind: ErrorKind;
}
