import type { IStreamingLoopDialect } from '../interfaces/i-streaming-loop-dialect.js';

/** The server-sent event loops of `_streaming.py`: the stock yield (`O _streaming.py:64-65@b90fe1f`). */
export const sseLoopDialect: IStreamingLoopDialect = {
  hasEventName: true,
  responseExpression: 'response',
  helperPrefix: '',
  renderYield: (data) => `yield process_data(data=${data}, cast_to=cast_to, response=response)`,
};

/**
 * The line loops of `_decoders/jsonl.py`, which hold each line as a `ServerSentEvent` with no event
 * name, so only the `data_starts_with` and fallthrough handlers can match one (F14 contract 6,
 * ruling ON-62). A yield builds the line as the decoder's line type, as the decoder always did
 * (`A _decoders/jsonl.py:49-59@40155da`).
 */
export const jsonLinesLoopDialect: IStreamingLoopDialect = {
  hasEventName: false,
  responseExpression: 'self.http_response',
  helperPrefix: '_streaming.',
  renderYield: (data) => `yield construct_type_unchecked(value=${data}, type_=self._line_type)`,
};
