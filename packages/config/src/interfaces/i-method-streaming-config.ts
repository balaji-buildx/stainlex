/**
 * A method's `streaming` block, which makes it a server-sent-event or JSON Lines stream (F14).
 *
 * @remarks
 * Only its presence and `type` are typed so far: M2b task 67 reads whether a method has the block,
 * which turns a `text/event-stream` response into an event stream rather than bytes (MB-2). The
 * other keys of the block are still reported as not yet honoured by the unhonoured-key report.
 */
export interface IMethodStreamingConfig {
  /** `sse` or `jsonl`: the streaming protocol; inferred from the response when omitted. */
  readonly type?: 'sse' | 'jsonl';
}
