/**
 * How a Python event loop writes the `streaming.on_event` handlers it holds: what its items are
 * called, what a `yield` builds and which names its error actions reach. A server-sent event loop
 * and a JSON Lines line loop differ in these and nothing else (F14 contracts 2, 3 and 6).
 */
export interface IStreamingLoopDialect {
  /** Whether an item has an event name, so an `event_type` handler can match it. */
  hasEventName: boolean;
  /**
   * The Python expression for the loop's response, handed to the error helpers.
   * @example `response` in `_streaming.py`, `self.http_response` in the JSON Lines decoder.
   */
  responseExpression: string;
  /**
   * What the error helpers `_event_error` and `_raise_on_error_property` are written after: empty
   * where the loop sits beside them, `_streaming.` where it reaches them through the module.
   */
  helperPrefix: string;
  /**
   * Writes the `yield` statement for an item's data.
   *
   * @param data - the Python expression for the item's parsed data.
   * @returns the statement.
   */
  renderYield(data: string): string;
}
