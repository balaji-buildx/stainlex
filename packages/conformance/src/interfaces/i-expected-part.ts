import type { IExpectedBytes } from './i-expected-bytes.js';
import type { IValueMatcher } from './i-value-matcher.js';

/**
 * One expected part of a `multipart/form-data` body, compared with the recorded part at the same
 * position (M2b task 64). A key left out is not checked.
 */
export interface IExpectedPart {
  /** The part's field name, exact. */
  name: string;
  /** The file name; a text part has none, so `absent` matches it. `sameAs` is not allowed. */
  filename?: IValueMatcher;
  /** The content type; a text part has none. `sameAs` is not allowed. */
  contentType?: IValueMatcher;
  /** A text part's value, exact; a file part fails it. */
  text?: string;
  /** The part's bytes. */
  bytes?: IExpectedBytes;
}
