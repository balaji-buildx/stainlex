import type { Socket } from 'node:net';
import type { Duplex } from 'node:stream';

import { loopTurnTickMs } from '../constants/scripted-server.constant.js';
import type { IArrivalStamp } from '../interfaces/i-arrival-stamp.js';
import type { IScriptedRoute } from '../interfaces/i-scripted-route.js';
import type { IScriptedServerSession } from '../interfaces/i-scripted-server-session.js';
import type { IMonotonicClock } from '../ports/monotonic-clock.port.js';
import type { ScriptedWebSocketService } from './scripted-web-socket.service.js';

/**
 * Owns the state of one scripted server start and its time: opens it, stamps its requests' arrivals
 * and answers, and closes it with the timers it owns (unconfirmed name).
 *
 * @remarks
 * Split from `NodeScriptedServer`, which keeps the HTTP server, the routing, the log and the answers.
 * Each session runs a loop-turn ticker every `loopTurnTickMs`, so a request stamped after the event loop
 * was blocked or starved of CPU can say how early it may have arrived
 * (`IRecordedRequest.earliestReceivedAtMs`). That bound only detects a stall, which makes the scenario
 * run again; it never widens a gap's band. The ticker is unreferenced, so it never keeps the process
 * alive, and closing the session clears it. Gaps are measured from these stamps, never slept against
 * (D68). Stainlex's own measurement rule, not Stainless behaviour.
 */
export class ScriptedServerSessionService {
  /**
   * @param monotonicClock - stamps the loop turns, the arrivals and the answers.
   * @param scriptedWebSocketService - builds the session's WebSocket server and ends its sockets.
   */
  constructor(
    private readonly monotonicClock: IMonotonicClock,
    private readonly scriptedWebSocketService: ScriptedWebSocketService,
  ) {}

  /**
   * Builds a fresh session for the given routes and starts its loop-turn ticker.
   *
   * @param routes - the scenario's routes; read, never changed.
   * @returns the session, with both loop turns at the current reading.
   */
  openSession(routes: readonly IScriptedRoute[]): IScriptedServerSession {
    const openedAtMs = this.monotonicClock.nowMs();
    const session: IScriptedServerSession = {
      routes,
      usedResponseCounts: routes.map(() => 0),
      recordedRequests: [],
      lastLoopTurnAtMs: openedAtMs,
      previousLoopTurnAtMs: openedAtMs,
      loopTurnTimer: setInterval(() => {
        session.previousLoopTurnAtMs = session.lastLoopTurnAtMs;
        session.lastLoopTurnAtMs = this.monotonicClock.nowMs();
      }, loopTurnTickMs).unref(),
      connectionCount: 0,
      connectionIndexBySocket: new WeakMap<Socket, number>(),
      pendingDelayTimers: new Set<NodeJS.Timeout>(),
      pendingResponseEnds: new Set<Promise<void>>(),
      webSocketServer: this.scriptedWebSocketService.createWebSocketServer(),
      refusedUpgradeSockets: new Set<Duplex>(),
    };
    return session;
  }

  /**
   * Stamps a request head that Node has just delivered.
   *
   * @param session - the server's state, whose loop turns bound the earliest arrival.
   * @returns the current reading, and the loop turn before this one as the earliest arrival.
   */
  stampArrival(session: IScriptedServerSession): IArrivalStamp {
    return {
      receivedAtMs: this.monotonicClock.nowMs(),
      earliestReceivedAtMs: session.previousLoopTurnAtMs,
    };
  }

  /**
   * Stamps the log entry's `respondedAtMs`. The caller writes the answer, or resets or ends the
   * connection, in the same synchronous step, so the client cannot have any of it before the stamp. The entry is replaced,
   * never changed in place.
   *
   * @param session - the server's state, which holds the log.
   * @param slot - the request's index in the log.
   */
  stampResponse(session: IScriptedServerSession, slot: number): void {
    const recordedRequest = session.recordedRequests[slot];
    if (recordedRequest !== undefined) {
      session.recordedRequests[slot] = {
        ...recordedRequest,
        respondedAtMs: this.monotonicClock.nowMs(),
      };
    }
  }

  /**
   * Stops the loop-turn ticker, cancels the pending `delayHeaders` and `chunks` timers, and ends every
   * accepted WebSocket and refused upgrade socket.
   *
   * @param session - the session to close; its timer set is emptied.
   */
  closeSession(session: IScriptedServerSession): void {
    clearInterval(session.loopTurnTimer);
    for (const timer of session.pendingDelayTimers) {
      clearTimeout(timer);
    }
    session.pendingDelayTimers.clear();
    this.scriptedWebSocketService.terminateSessions(session);
  }
}
