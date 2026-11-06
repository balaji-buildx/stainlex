/**
 * One `streaming.on_event` handler (F14): what it matches and what it does on a match.
 *
 * @remarks
 * The schema requires `handle`, and `event_type` for an explicit `event` kind or `data_starts_with`
 * for an explicit `data` kind (config reference: required). `kind` is inferred when omitted.
 */
export interface IStreamingHandlerConfig {
  /** `event`, `data` or `fallthrough`: what the handler matches. */
  readonly kind?: 'event' | 'data' | 'fallthrough';
  /** `yield`, `done`, `error`, `break` or `continue`: the action on a match. */
  readonly handle: 'yield' | 'done' | 'error' | 'break' | 'continue';
  /** The SSE event type or types matched; `null` matches an event with no `event:` line. */
  readonly event_type?: string | readonly string[] | null;
  /** Matches when the event data starts with this text, for example `[DONE]`. */
  readonly data_starts_with?: string;
  /** A property whose presence marks the event as an error. */
  readonly error_property?: string;
}
