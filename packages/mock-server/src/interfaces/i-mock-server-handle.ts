/**
 * A running mock server, as the caller sees it: where to send requests and how to end it.
 */
export interface IMockServerHandle {
  /** The server's origin without a trailing slash, for example `http://127.0.0.1:4010`. */
  baseUrl: string;
  /**
   * Stops the server and waits until its process has exited, so the port is free when this resolves.
   * Calling it on a server that has already exited resolves at once.
   */
  stop(): Promise<void>;
}
