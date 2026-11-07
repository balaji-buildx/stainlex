/**
 * How a test's WebSocket client saw one exchange with the scripted server end (unconfirmed name).
 */
export interface IWebSocketExchange {
  /** The text of every message the server sent, in order. */
  received: string[];
  /** The close code the client saw: 1006 when the socket ended with no close frame. */
  closeCode: number;
}
