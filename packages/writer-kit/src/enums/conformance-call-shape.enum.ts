/**
 * How a conformance driver calls one name-map entry (M2b task 66).
 *
 * @remarks
 * The driver reads it to decide the argument layout and which call modes the entry may run in:
 * - `request`: an HTTP method, called with its positional arguments, its params object when it has
 *   one, and the request options last;
 * - `webhookUnwrap`: a webhook-unwrap method (F17), called with the body, then `{ headers, secret }`
 *   when it verifies, and never with request options;
 * - `webSocket`: a resource's WebSocket class (F14), reached only by a `webSocketSession` call, which
 *   builds the class rather than calling a method.
 */
export enum ConformanceCallShape {
  request = 'request',
  webhookUnwrap = 'webhookUnwrap',
  webSocket = 'webSocket',
}
