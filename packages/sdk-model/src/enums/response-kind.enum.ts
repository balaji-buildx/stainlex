/**
 * What a method's success response body is, read from the media type it is sent as (F14, F15).
 *
 * @remarks
 * `ResponseKind` is an unconfirmed name (M2b task 67). The media type each value is read from is
 * read by `toResponseKind` in `media-type-encoding.constant.ts`.
 */
export enum ResponseKind {
  /** A JSON body, typed by its schema. */
  json = 'json',
  /**
   * A body returned as bytes: any type no other kind covers, a `text/event-stream` response of a
   * method without a `streaming` block (MB-2), and a `multipart/*` response (MB-4).
   */
  binary = 'binary',
  /** A `text/*` body, returned as a string (MB-4). */
  text = 'text',
  /** A `text/event-stream` body of a method with a `streaming` block (F14). */
  sse = 'sse',
  /** A JSON Lines body (`application/x-ndjson`, `application/jsonl`, `application/x-jsonl`; MB-1). */
  jsonl = 'jsonl',
  /** No body: no success response, or one with no `content`. */
  none = 'none',
}
