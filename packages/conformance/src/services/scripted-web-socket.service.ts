import type { Duplex } from 'node:stream';

import type { JsonValue } from '@stainlex/config';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';

import { unmatchedRequestStatus } from '../constants/scripted-server.constant.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IScriptedServerSession } from '../interfaces/i-scripted-server-session.js';
import type { IWebSocketStep } from '../interfaces/i-web-socket-step.js';
import type { IWebSocketUpgrade } from '../interfaces/i-web-socket-upgrade.js';

/**
 * Runs the scripted server's `webSocket` action: accepts the upgrade, records the client's messages
 * and the close code, and runs the server's steps in order (M2b task 65) (unconfirmed name).
 *
 * @remarks
 * Split from `NodeScriptedServer`, which keeps the routing and the log entry each upgrade takes. Each
 * server start gets its own `WebSocketServer({ noServer: true })`, held on the session, so `stop` can
 * end its sockets: `closeAllConnections` does not reach a socket the HTTP server has handed over.
 */
export class ScriptedWebSocketService {
  /**
   * Builds the WebSocket server of one scripted server start. It listens on nothing; the HTTP
   * server's `upgrade` event feeds it.
   *
   * @returns the WebSocket server.
   */
  createWebSocketServer(): WebSocketServer {
    return new WebSocketServer({ noServer: true });
  }

  /**
   * Accepts an upgrade whose scripted response is `webSocket`, records the exchange at `slot`, and runs
   * the steps.
   *
   * @remarks
   * - Each client message is parsed as JSON; a message that is not JSON is recorded as its text. The
   *   log entry is replaced, never changed in place, after every message and on close.
   * - The close handler writes the close code the server saw (1006 when the socket ended with no close
   *   frame), then resolves a promise held in `pendingResponseEnds`, which is what `settle` waits for.
   * - An upgrade the WebSocket server rejects (a malformed handshake) is answered by `ws` itself and
   *   keeps `webSocketMessages: []`, `closeCode: null`, which the comparison fails.
   * - A protocol error from the client (an invalid frame, invalid UTF-8) emits `error` on the socket;
   *   it is swallowed, and the `close` that follows records the code (1002, 1007 or 1009).
   *
   * @param session - the server's state, holding the WebSocket server, the log and the pending ends.
   * @param slot - the upgrade request's index in the log.
   * @param upgrade - the HTTP server's `upgrade` event.
   * @param steps - the server's steps.
   */
  acceptSession(
    session: IScriptedServerSession,
    slot: number,
    upgrade: IWebSocketUpgrade,
    steps: readonly IWebSocketStep[],
  ): void {
    session.webSocketServer.handleUpgrade(
      upgrade.request,
      upgrade.socket,
      upgrade.head,
      (socket) => {
        const messages = this.recordExchange(session, slot, socket);
        void this.runSteps(socket, steps, messages);
      },
    );
  }

  /**
   * Answers an upgrade that drew no `webSocket` response with a raw 599, then destroys the socket once
   * the answer is written, as `ws`'s own `abortHandshake` does.
   *
   * @remarks
   * The HTTP server has stopped listening to the socket, and it allows half-open sockets, so `end`
   * alone would leave it open for as long as the client keeps its side, and `stop` would wait on it.
   * An `error` (a client reset) is swallowed rather than thrown in the harness. Until it closes, the
   * socket is held in `refusedUpgradeSockets`, which `terminateSessions` destroys.
   *
   * @param session - the server's state, holding the refused sockets.
   * @param socket - the upgrade's socket.
   */
  refuseUpgrade(session: IScriptedServerSession, socket: Duplex): void {
    session.refusedUpgradeSockets.add(socket);
    socket.on('error', () => undefined);
    socket.once('close', () => session.refusedUpgradeSockets.delete(socket));
    socket.once('finish', () => socket.destroy());
    socket.end(
      `HTTP/1.1 ${unmatchedRequestStatus} Unmatched\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`,
    );
  }

  /**
   * Ends every accepted WebSocket at once, with no close frame, destroys every refused upgrade socket,
   * and closes the WebSocket server.
   *
   * @param session - the server's state, holding the WebSocket server and the refused sockets.
   */
  terminateSessions(session: IScriptedServerSession): void {
    for (const socket of session.webSocketServer.clients) {
      socket.terminate();
    }
    for (const socket of session.refusedUpgradeSockets) {
      socket.destroy();
    }
    session.webSocketServer.close();
  }

  /**
   * Records the client's messages and the close code into the log entry at `slot`.
   *
   * @param session - the server's state.
   * @param slot - the request's index in the log.
   * @param socket - the accepted WebSocket.
   * @returns the list the messages are collected into, which `receive` steps count.
   */
  private recordExchange(
    session: IScriptedServerSession,
    slot: number,
    socket: WebSocket,
  ): JsonValue[] {
    const messages: JsonValue[] = [];
    const closed = new Promise<void>((resolve) => {
      socket.once('close', (closeCode: number) => {
        this.updateLog(session, slot, { webSocketMessages: [...messages], closeCode });
        session.pendingResponseEnds.delete(closed);
        resolve();
      });
    });
    session.pendingResponseEnds.add(closed);
    socket.on('error', () => undefined);
    socket.on('message', (data: RawData) => {
      messages.push(this.parseMessage(data));
      this.updateLog(session, slot, { webSocketMessages: [...messages] });
    });
    return messages;
  }

  /**
   * Replaces the log entry at `slot` with the given fields changed.
   *
   * @param session - the server's state, holding the log.
   * @param slot - the request's index in the log.
   * @param fields - the fields to change.
   */
  private updateLog(
    session: IScriptedServerSession,
    slot: number,
    fields: Partial<IRecordedRequest>,
  ): void {
    const recordedRequest = session.recordedRequests[slot];
    if (recordedRequest !== undefined) {
      session.recordedRequests[slot] = { ...recordedRequest, ...fields };
    }
  }

  /**
   * Decodes one client message as UTF-8 and parses it as JSON.
   *
   * @param data - the message as `ws` delivers it.
   * @returns the parsed value, or the text itself when it is not JSON.
   */
  private parseMessage(data: RawData): JsonValue {
    let bytes: Buffer;
    if (Buffer.isBuffer(data)) {
      bytes = data;
    } else if (Array.isArray(data)) {
      bytes = Buffer.concat(data);
    } else {
      bytes = Buffer.from(data);
    }
    const text = bytes.toString('utf8');
    try {
      // The `any` from `JSON.parse` is narrowed by construction: it only ever yields JSON values.
      return JSON.parse(text) as JsonValue;
    } catch {
      return text;
    }
  }

  /**
   * Runs the server's steps in order. `close` and `terminate` end the run, and so does the socket
   * closing first.
   *
   * @param socket - the accepted WebSocket.
   * @param steps - the server's steps.
   * @param messages - the client's messages so far, filled in as they arrive.
   */
  private async runSteps(
    socket: WebSocket,
    steps: readonly IWebSocketStep[],
    messages: readonly JsonValue[],
  ): Promise<void> {
    let receivedCount = 0;
    for (const step of steps) {
      if (socket.readyState !== socket.OPEN) {
        return;
      }
      if (step.receive !== undefined) {
        receivedCount += step.receive;
        await this.waitForMessages(socket, messages, receivedCount);
      } else if (step.close !== undefined) {
        socket.close(step.close);
        return;
      } else if (step.terminate === true) {
        socket.terminate();
        return;
      } else {
        socket.send(JSON.stringify(step.send ?? null));
      }
    }
  }

  /**
   * Waits until `count` client messages have arrived in all, or the socket has closed.
   *
   * @remarks
   * The recording `message` listener was added first, so it has pushed each message before this one
   * counts it. Messages that arrived before the wait began count too.
   *
   * @param socket - the accepted WebSocket.
   * @param messages - the client's messages so far.
   * @param count - the total to wait for.
   * @returns resolves once the count is reached or the socket closed.
   */
  private waitForMessages(
    socket: WebSocket,
    messages: readonly JsonValue[],
    count: number,
  ): Promise<void> {
    return new Promise((resolve) => {
      const check = (): void => {
        if (messages.length >= count || socket.readyState !== socket.OPEN) {
          socket.off('message', check);
          socket.off('close', check);
          resolve();
        }
      };
      socket.on('message', check);
      socket.on('close', check);
      check();
    });
  }
}
