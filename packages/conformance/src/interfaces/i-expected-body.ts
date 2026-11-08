import type { JsonValue } from '@stainlex/config';

import type { IExpectedBytes } from './i-expected-bytes.js';
import type { IExpectedPart } from './i-expected-part.js';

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
  /**
   * A `multipart/form-data` body whose parts match these one for one, in order. The boundary is never
   * checked (M2b task 64).
   */
  multipart?: IExpectedPart[];
  /** The body's bytes, by size and hash (M2b task 64). */
  bytes?: IExpectedBytes;
}
