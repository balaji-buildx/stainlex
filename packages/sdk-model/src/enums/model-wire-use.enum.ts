/**
 * Which sides of the wire a declared model is used on (TS-2, OD-6): what a caller sends, what the
 * API returns, or both.
 *
 * @remarks
 * Only `both` changes TypeScript output: such a model is written as `X` and `XParam`, as
 * Cloudflare's SDK writes its two-sided models (CF-M2c 6). A one-sided model stays unsuffixed, as
 * Anthropic writes its models (OD-6, kept in OD-45).
 */
export enum ModelWireUse {
  /** Reached only from what a caller sends: params fields, bodies and websocket client events. */
  request = 'request',
  /**
   * Reached only from what the API returns (responses, stream, server and webhook events), or from
   * nothing at all.
   */
  response = 'response',
  /** Reached from both sides. */
  both = 'both',
}
