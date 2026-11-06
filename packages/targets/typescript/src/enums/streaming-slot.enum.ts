/**
 * The named slots of the streaming template, `runtime/src/core/streaming.ts`: its own slot set, apart
 * from `ClientBaseSlot` (ruling 21-a). Both are block slots holding the SDK's rendered `on_event`
 * handlers (M2-Q23), each an `if` per handler in declared order, filled by
 * `StreamingHandlerFillService`. Until task 73 renders them, each holds the one fallthrough `yield`
 * that M2-Q41 makes the default. Unconfirmed name.
 */
export enum StreamingSlot {
  /** Block: the handlers of a server-sent event, in `Stream.fromSSEResponse`'s loop over `sse`. */
  sseEventHandlers = 'sseEventHandlers',
  /**
   * Block: the handlers of a JSON line, in `Stream.fromReadableStream`'s loop over `line`; only
   * `data_starts_with` and fallthrough handlers ever apply to a line (M2-Q41).
   */
  jsonlLineHandlers = 'jsonlLineHandlers',
}
