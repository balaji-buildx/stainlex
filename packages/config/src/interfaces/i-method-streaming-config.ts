/**
 * A method's `streaming` block, which makes it a server-sent-event or JSON Lines stream (F14).
 *
 * @remarks
 * Only the keys the SDK model reads are typed (M2b tasks 67 and 71). `method_name` names a separate
 * streaming method in Go and Ruby only, so it has no TypeScript meaning and stays unhonoured (MB-7);
 * `synthesize_event_and_data_properties` has an undocumented effect and raises the D22 Warning.
 * Both are reported by the unhonoured-key report.
 */
export interface IMethodStreamingConfig {
  /** `sse` or `jsonl`: the streaming protocol; inferred from the response when omitted. */
  readonly type?: 'sse' | 'jsonl';
  /**
   * The request parameter that switches streaming on, for example `stream`, or `null` when the
   * endpoint always streams. The schema requires it (config reference: required).
   */
  readonly param_discriminator: string | null;
  /** The base name of the `…NonStreaming` and `…Streaming` params types; inferred when omitted. */
  readonly params_type_name?: string;
  /** The declared model, `<resource>.<model>`, that types each event; the response schema otherwise. */
  readonly stream_event_model?: string;
  /** The languages that get no streaming for this method. */
  readonly skip?: readonly string[];
}
