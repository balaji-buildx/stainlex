import type { StreamFormat } from '../enums/stream-format.enum.js';

/**
 * The media type a success response streams as, among those it offers, with the format it reads
 * as (F14): what types a streaming method's events when no `stream_event_model` does.
 */
export interface IStreamedBody {
  /** The media type, as the spec writes it, for example `text/event-stream`. */
  mediaType: string;
  /** `sse` for `text/event-stream`, `jsonl` for a JSON Lines type. */
  format: StreamFormat;
}
