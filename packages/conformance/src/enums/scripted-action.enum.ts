/**
 * What the scripted server does with one request to a route (M2a actions, then M2b's `chunks`; `binary`
 * is M2b task 64, and the design's `echoMultipart` is not built, MB-11).
 */
export enum ScriptedAction {
  /** Answers at once with `status`, `headers` and a body. */
  respond = 'respond',
  /** Answers like `respond`, after holding the headers back for `delayMs` milliseconds. */
  delayHeaders = 'delayHeaders',
  /** Never answers. */
  hang = 'hang',
  /** Destroys the socket without answering. */
  resetSocket = 'resetSocket',
  /** Closes the connection without answering, after the request head arrives. */
  refuse = 'refuse',
  /**
   * Writes the head with `status` and `headers`, then each of `chunks` as written, `chunkDelayMs` apart,
   * then ends the body (M2b task 63).
   */
  chunks = 'chunks',
}
