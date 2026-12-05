/**
 * The named slots of the Python runtime templates, each a block between `# @stainlex-slot <name>`
 * and `# @stainlex-slot-end` that `RuntimeTemplateService` fills from the SDK model, so no SDK ships
 * a marker. Unconfirmed name.
 */
export enum RuntimeTemplateSlot {
  /** `_streaming.py`, the body of `Stream.__stream__`'s loop over `sse`: the `on_event` handlers. */
  sseEventHandlers = 'sseEventHandlers',
  /** `_streaming.py`, the body of `AsyncStream.__stream__`'s loop: the same handlers, written async. */
  asyncSseEventHandlers = 'asyncSseEventHandlers',
  /** `_decoders/jsonl.py`, the body of `JSONLDecoder.__decode__`'s loop over `sse`: the handlers that apply to a line. */
  jsonlLineHandlers = 'jsonlLineHandlers',
  /** `_decoders/jsonl.py`, the body of `AsyncJSONLDecoder.__decode__`'s loop: the same handlers, written async. */
  asyncJsonlLineHandlers = 'asyncJsonlLineHandlers',
  /** `_response.py`: the import of `JSONLDecoder`, kept only when a JSON Lines method is written. */
  jsonlDecoderImport = 'jsonlDecoderImport',
  /** `_response.py`, in `_parse`: the JSON Lines branch, kept only when a JSON Lines method is written. */
  jsonlDecoderParse = 'jsonlDecoderParse',
  /**
   * `_types.py`, `_models.py` and `_base_client.py`: the per-request `security` option, kept only with
   * per-endpoint security (M7 parity round 3).
   */
  requestSecurityOption = 'requestSecurityOption',
}
