/**
 * The bytes of a request body and the content type that goes with them.
 */
export interface IEncodedBody {
  /** The encoded body; `null` for none. */
  bytes: Uint8Array | null;
  /** The content type the body implies; `null` when it implies none. */
  contentType: string | null;
}
