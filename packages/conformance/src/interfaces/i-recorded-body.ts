import type { IRecordedPart } from './i-recorded-part.js';

/**
 * The body half of a recorded request, which the request-body reader fills once the body has arrived
 * (M2b task 64) (unconfirmed name).
 */
export interface IRecordedBody {
  /** The request body, read in full and decoded as UTF-8; empty when there is none. */
  body: string;
  /** The body's length in bytes, before decoding; 0 until it has been read. */
  bodySize: number;
  /** The lower-case hex SHA-256 of the body's bytes; until it has been read, the hash of no bytes. */
  bodySha256: string;
  /**
   * The parts of a `multipart/form-data` body, in wire order, as `Request.formData()` parses it.
   * `null` for any other content type, and for a multipart body that does not parse.
   */
  parts: IRecordedPart[] | null;
}
