import type { StreamingSlot } from '../enums/streaming-slot.enum.js';

/**
 * One loop of the streaming template, `runtime/src/core/streaming.ts`, as its handler code reads
 * it: the names in scope where the handlers are written (task 72's vocabulary).
 */
export interface IStreamingLoop {
  /** The slot the loop's handlers fill. */
  slot: StreamingSlot;
  /** The item's data as text: `sse.data`, or the JSON Lines `line`. */
  data: string;
  /** The response headers an error carries: `response.headers`, or `undefined` for a line. */
  headers: string;
  /** The iterator the item came from, which a `done` drains: `events` or `lines`. */
  iterator: string;
  /** The item's event name, `sse.event`; `null` for a JSON Lines line, which has none. */
  eventName: string | null;
}
