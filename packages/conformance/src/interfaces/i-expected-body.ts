import type { JsonValue } from '@stainlex/config';

/**
 * A check on a recorded request's body. Exactly one key is set.
 */
export interface IExpectedBody {
  /** Deep-equal to this JSON. */
  json?: JsonValue;
  /** Equal to this text. */
  text?: string;
  /** Empty. */
  empty?: true;
}
