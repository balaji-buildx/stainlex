/**
 * How a streaming method's response body is framed (F14): the `type` of its `streaming` block.
 *
 * @remarks
 * `StreamFormat` is an unconfirmed name (M2b task 71). The block's `type` wins; without it the
 * format is read from the success response's streamed media type, and falls back to `sse` (F14).
 */
export enum StreamFormat {
  /** Server-sent events (`text/event-stream`), parsed per the WHATWG event-stream format. */
  sse = 'sse',
  /** JSON Lines: one JSON value per non-empty line (MB-1). */
  jsonl = 'jsonl',
}
