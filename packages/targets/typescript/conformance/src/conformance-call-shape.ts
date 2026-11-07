/**
 * How the driver calls one name-map entry.
 *
 * @remarks
 * Mirrors `ConformanceCallShape` in `@stainlex/writer-kit`, value for value (see
 * `interfaces/i-json-value.ts` for why the template keeps its own copy):
 * - `request`: an HTTP method, with the request options last;
 * - `webhookUnwrap`: a webhook-unwrap method, called with the body, then `{ headers, secret }` when it
 *   verifies, and never with request options;
 * - `webSocket`: a WebSocket class, reached only by a `webSocketSession` call.
 */
export enum ConformanceCallShape {
  request = 'request',
  webhookUnwrap = 'webhookUnwrap',
  webSocket = 'webSocket',
}
