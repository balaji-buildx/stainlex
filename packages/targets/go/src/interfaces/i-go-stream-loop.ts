/**
 * One loop of a Go stream runtime file that the `streaming.on_event` handlers are written into:
 * what it calls the item's data and name.
 */
export interface IGoStreamLoop {
  /** The template slot inside the loop, for example `sse-event-handlers`. */
  slot: string;
  /** The expression of the item's data, for example `s.decoder.Event().Data`. */
  data: string;
  /** The expression of the event's name, or `null` for a JSON Lines line, which has none. */
  eventName: string | null;
}
