import type { Socket } from 'node:net';
import type { Duplex } from 'node:stream';

import type { WebSocketServer } from 'ws';

import type { IRecordedRequest } from './i-recorded-request.js';
import type { IScriptedRoute } from './i-scripted-route.js';

/**
 * The state of one `IScriptedServer.start`, private to `NodeScriptedServer` (unconfirmed name).
 *
 * @remarks
 * Each start gets its own, so two servers never share a queue, a log or a connection count.
 */
export interface IScriptedServerSession {
  /** The routes as the scenario gave them; never changed. */
  routes: readonly IScriptedRoute[];
  /** How many responses each route has used, by its index in `routes`. */
  usedResponseCounts: number[];
  /** Every request so far, in arrival order. */
  recordedRequests: IRecordedRequest[];
  /** The clock reading at the event loop's latest {@link loopTurnTimer} tick. */
  lastLoopTurnAtMs: number;
  /** The clock reading at the tick before {@link lastLoopTurnAtMs}: a request's earliest arrival. */
  previousLoopTurnAtMs: number;
  /** Notes each loop turn every `loopTurnTickMs`; unreferenced, and cleared by `stop`. */
  loopTurnTimer: NodeJS.Timeout;
  /** How many connections the server has accepted. */
  connectionCount: number;
  /** The index each accepted connection was given. */
  connectionIndexBySocket: WeakMap<Socket, number>;
  /** The `delayHeaders` and `chunks` timers still waiting; `stop` clears them so none fires after it. */
  pendingDelayTimers: Set<NodeJS.Timeout>;
  /**
   * One promise per `chunks` response or accepted WebSocket still open. Each resolves in its `close`
   * handler, after the log entry is written, and removes itself, so `settle` can wait for the log to be
   * final.
   */
  pendingResponseEnds: Set<Promise<void>>;
  /** Accepts the `webSocket` upgrades; it listens on nothing, the HTTP server's `upgrade` event feeds it. */
  webSocketServer: WebSocketServer;
  /**
   * The upgrade sockets answered 599 and not yet closed. The HTTP server no longer tracks a socket it
   * has handed to `upgrade`, so `stop` destroys these itself.
   */
  refusedUpgradeSockets: Set<Duplex>;
}
