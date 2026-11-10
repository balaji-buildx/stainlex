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
   * `application/x-ndjson`: with a required body, one positional body parameter holding a file, sent
   * as raw bytes under the declared media type, like `binary` (CF-TS
   * `vectorize/indexes/indexes.ts:210-223` via R5 section 1). An optional body has no evidence and is
   * refused like `jsonl`. The Python and Go forms are not decided.
   */
  ndjson = 'ndjson',
  /**
   * `application/jsonl` or `application/x-jsonl`: refused by the writer, because no source shows how
   * Stainless sends them (UNCONFIRMED; M2-Q22).
   */
  jsonl = 'jsonl',
}
