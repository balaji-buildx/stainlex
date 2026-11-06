/**
 * What one `streaming.on_event` handler matches (F14 contract 2): its `kind`.
 *
 * @remarks
 * `StreamingMatch` is an unconfirmed name (M2b task 71). An absent `kind` is inferred: `event` when
 * the handler sets `event_type`, else `data` when it sets `data_starts_with`, else `fallthrough`
 * (the last is stainlex's reading, UNCONFIRMED).
 */
export enum StreamingMatch {
  /** The SSE event's name is one of the handler's event types; `null` matches an event with none. */
  event = 'event',
  /** The event's data starts with the handler's prefix. */
  data = 'data',
  /** Any event. */
  fallthrough = 'fallthrough',
}
