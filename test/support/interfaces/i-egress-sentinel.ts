import type { Socket } from 'node:net';

/**
 * The shapes of the egress sentinel (M7 task 644): what proves a suite sent no request beyond
 * localhost, from its own process and from the tools it starts.
 */

/**
 * Where an attempt to reach a host was seen: `proxy` when a child process asked the recording proxy
 * for it (a plain request or a `CONNECT`), `process` when a socket of the test process itself looked
 * the host up or tried to connect to it.
 */
export type EgressAttemptSource = 'proxy' | 'process';

/** One attempt to reach a host beyond the loopback interface. */
export interface IEgressAttempt {
  /** Where it was seen. */
  readonly source: EgressAttemptSource;
  /** The host (and port, for the proxy) it was for, as the client named it. */
  readonly target: string;
}

/** A started sentinel: the proxy environment to give child processes, and what it recorded. */
export interface IEgressSentinel {
  /** `http://127.0.0.1:<port>`: the recording proxy, which refuses every request it receives. */
  readonly proxyUrl: string;
  /**
   * The variables that route a child's HTTP and HTTPS through the proxy, loopback excepted:
   * `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY` (both spellings) and `NO_PROXY`.
   */
  readonly environment: Readonly<Record<string, string>>;
  /** Every attempt beyond loopback, in the order seen. */
  readonly attempts: readonly IEgressAttempt[];
  /** How many loopback connections the test process made: non-zero proves the watch saw traffic. */
  readonly loopbackConnectionCount: number;
  /** Forgets every attempt recorded so far, after a positive control. */
  clear(): void;
  /**
   * Stops the proxy and the process watch.
   *
   * @returns resolves once the port is released.
   */
  stop(): Promise<void>;
}

/** The message Node's `net.client.socket` diagnostics channel publishes for each client socket. */
export interface IClientSocketMessage {
  readonly socket: Socket;
}

/** What the sentinel has seen so far: its attempts beyond loopback and its loopback count. */
export interface IEgressRecord {
  /** Every attempt beyond loopback, in the order seen. */
  readonly attempts: IEgressAttempt[];
  /** How many loopback connections the test process made. */
  loopbackConnectionCount: number;
}
