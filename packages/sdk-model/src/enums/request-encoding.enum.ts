/**
 * How a method's request body travels, read from the media type it is sent as (F15).
 *
 * @remarks
 * `RequestEncoding` is an unconfirmed name (M2b task 67). The media type each value is read from is
 * read by `toRequestEncoding` in `media-type-encoding.constant.ts`.
 */
export enum RequestEncoding {
  /** A JSON body (`application/json` or a `+json` type): one parameter per property, or sent whole. */
  json = 'json',
  /** A `multipart/form-data` body: read like a JSON object body, a binary string being a file. */
  multipart = 'multipart',
  /**
   * An `application/x-www-form-urlencoded` body: read like a JSON object body and sent with the F19
   * query rules (`Method/FormUrlEncodedBody`, Note: Stainless's handling is UNCONFIRMED).
   */
  formUrlEncoded = 'formUrlEncoded',
  /** Any other non-text, non-JSON type: one positional body parameter holding a file (MB-3). */
  binary = 'binary',
  /** A `text/*` body: one positional `string` body parameter (MB-3). */
  text = 'text',
  /**
   * `application/x-ndjson`, `application/jsonl` or `application/x-jsonl`: refused by the writer until
   * M3 (M2-Q22).
   */
  ndjson = 'ndjson',
}
