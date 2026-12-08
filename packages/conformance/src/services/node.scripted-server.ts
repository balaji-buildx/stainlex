import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import type { Duplex } from 'node:stream';

import {
  scriptedServerHost,
  unmatchedRequestBody,
  unmatchedRequestStatus,
} from '../constants/scripted-server.constant.js';
import { ResponseEnd } from '../enums/response-end.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IArrivalStamp } from '../interfaces/i-arrival-stamp.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IRequestTarget } from '../interfaces/i-request-target.js';
import type { IScriptedResponse } from '../interfaces/i-scripted-response.js';
import type { IScriptedRoute } from '../interfaces/i-scripted-route.js';
import type { IScriptedServerHandle } from '../interfaces/i-scripted-server-handle.js';
import type { IScriptedServerSession } from '../interfaces/i-scripted-server-session.js';
import type { IWebSocketUpgrade } from '../interfaces/i-web-socket-upgrade.js';
import type { IScriptedServer } from '../ports/scripted-server.port.js';
import type { RequestBodyReaderService } from './request-body-reader.service.js';
import type { ScriptedResponseWriterService } from './scripted-response-writer.service.js';
import type { ScriptedServerSessionService } from './scripted-server-session.service.js';
import type { ScriptedWebSocketService } from './scripted-web-socket.service.js';

/** The actions not stamped when `answer` starts: `delayHeaders` stamps at its write, the rest never answer. */
const unstampedAnswerActions: ReadonlySet<ScriptedAction> = new Set([
  ScriptedAction.delayHeaders,
  ScriptedAction.hang,
  ScriptedAction.webSocket,
]);

/** What a request with no scripted response left is answered with. */
const unmatchedResponse: IScriptedResponse = {
  action: ScriptedAction.respond,
  status: unmatchedRequestStatus,
  body: unmatchedRequestBody,
};

/**
 * The `node:http` adapter of the `IScriptedServer` port: a deterministic recording server on
 * `127.0.0.1` (F20, design §5.2).
 *
 * @remarks
 * A route matches the upper-cased method and the exact pathname, and answers with its next scripted
 * response. Everything that fixes a request's place happens synchronously on Node's `request` event:
 * the monotonic stamp, the queue entry it takes and its slot in the log. Only then is the body read,
 * so concurrent requests can never swap queue entries. Every answer carries `connection: close`, so
 * each attempt of a retrying client arrives on a fresh connection (Review Focus 2).
 *
 * A `GET` with `Upgrade: websocket` takes its route's next response the same way. When that is a
 * `webSocket` action, the WebSocket is accepted and its steps run; otherwise the upgrade is answered 599
 * and recorded as unmatched. A plain request that draws a `webSocket` response is answered 599 and
 * recorded as unmatched too (M2b task 65).
 */
export class NodeScriptedServer implements IScriptedServer {
  /**
   * @param requestBodyReaderService - reads each body into its text, size, hash and multipart parts.
   * @param scriptedResponseWriterService - writes the `respond`, `delayHeaders` and `binary` answers,
   *   and the headers of every answer.
   * @param scriptedWebSocketService - accepts `webSocket` upgrades, records them and runs their steps.
   * @param scriptedServerSessionService - opens each start's state, stamps its arrivals and answers,
   *   and closes it with its timers.
   */
  constructor(
    private readonly requestBodyReaderService: RequestBodyReaderService,
    private readonly scriptedResponseWriterService: ScriptedResponseWriterService,
    private readonly scriptedWebSocketService: ScriptedWebSocketService,
    private readonly scriptedServerSessionService: ScriptedServerSessionService,
  ) {}

  /**
   * Starts a server on `127.0.0.1:0` for the given routes.
   *
   * @param routes - the scenario's routes; read, never changed.
   * @returns the running server's handle, once it is listening.
   */
  async start(routes: readonly IScriptedRoute[]): Promise<IScriptedServerHandle> {
    const session = this.scriptedServerSessionService.openSession(routes);
    const server = createServer((request, response) => {
      this.handleRequest(session, request, response);
    });
    server.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
      this.handleUpgrade(session, { request, socket, head });
    });
    server.on('connection', (socket: Socket) => {
      session.connectionIndexBySocket.set(socket, session.connectionCount);
      session.connectionCount += 1;
    });
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, scriptedServerHost, resolve);
      });
    } catch (error) {
      // No handle is returned, so `stop` never runs: close the session's ticker and timers here.
      this.scriptedServerSessionService.closeSession(session);
      throw error;
    }
    // A server listening on a TCP host always reports an `AddressInfo`, never a pipe name or null.
    const { port } = server.address() as AddressInfo;
    let stopping: Promise<void> | undefined;
    return {
      origin: `http://${scriptedServerHost}:${port}`,
      listRecordedRequests: () => [...session.recordedRequests],
      settle: (timeoutMs) => this.settleOpenResponses(session, timeoutMs),
      stop: () => (stopping ??= this.closeServer(server, session)),
    };
  }

  /**
   * Stamps, routes and logs one request, then reads its body and answers it.
   *
   * @param session - the server's state.
   * @param request - the request, whose head has just arrived.
   * @param response - where the answer goes.
   */
  private handleRequest(
    session: IScriptedServerSession,
    request: IncomingMessage,
    response: ServerResponse,
  ): void {
    const arrivalStamp = this.scriptedServerSessionService.stampArrival(session);
    const takenResponse = this.takeScriptedResponse(session, request);
    const scriptedResponse =
      takenResponse?.action === ScriptedAction.webSocket ? undefined : takenResponse;
    const isUnmatched = scriptedResponse === undefined;
    const recordedRequest = this.toRecordedRequest(session, request, arrivalStamp, isUnmatched);
    const slot = session.recordedRequests.push(recordedRequest) - 1;
    // A client that aborts mid-body leaves nothing to answer; its request stays logged, body empty.
    // A multipart body that does not parse is not a rejection: it records `parts: null`.
    void this.requestBodyReaderService.readRecordedBody(request).then(
      (recordedBody) => {
        session.recordedRequests[slot] = { ...recordedRequest, ...recordedBody };
        this.answer(session, slot, response, scriptedResponse ?? unmatchedResponse);
      },
      () => undefined,
    );
  }

  /**
   * Stamps, routes and logs one upgrade, then accepts the WebSocket when its response is `webSocket`,
   * or answers 599 and closes the socket when it is not.
   *
   * @param session - the server's state.
   * @param upgrade - the `upgrade` event, whose request head has just arrived.
   */
  private handleUpgrade(session: IScriptedServerSession, upgrade: IWebSocketUpgrade): void {
    const arrivalStamp = this.scriptedServerSessionService.stampArrival(session);
    const scriptedResponse = this.takeScriptedResponse(session, upgrade.request);
    const steps =
      scriptedResponse?.action === ScriptedAction.webSocket
        ? (scriptedResponse.webSocket ?? [])
        : undefined;
    const recordedRequest = this.toRecordedRequest(
      session,
      upgrade.request,
      arrivalStamp,
      steps === undefined,
    );
    if (steps === undefined) {
      session.recordedRequests.push(recordedRequest);
      this.scriptedWebSocketService.refuseUpgrade(session, upgrade.socket);
      return;
    }
    const slot = session.recordedRequests.push({ ...recordedRequest, webSocketMessages: [] }) - 1;
    this.scriptedWebSocketService.acceptSession(session, slot, upgrade, steps);
  }

  /**
   * Finds the request's route and takes its next response.
   *
   * @param session - the server's state; the route's used count moves on when a response is taken.
   * @param request - the request to route.
   * @returns the scripted response, or `undefined` when no route matches or its queue is spent.
   */
  private takeScriptedResponse(
    session: IScriptedServerSession,
    request: IncomingMessage,
  ): IScriptedResponse | undefined {
    const { path } = this.splitRequestTarget(request);
    const routeIndex = session.routes.findIndex(
      (route) => route.method.toUpperCase() === request.method && route.path === path,
    );
    const route = session.routes[routeIndex];
    if (route === undefined) {
      return undefined;
    }
    const usedCount = session.usedResponseCounts[routeIndex] ?? 0;
    const scriptedResponse = route.responses[usedCount];
    if (scriptedResponse === undefined) {
      return undefined;
    }
    session.usedResponseCounts[routeIndex] = usedCount + 1;
    return scriptedResponse;
  }

  /**
   * Builds a request's log entry, with an empty body until the body has been read.
   *
   * @param session - the server's state, for the connection index.
   * @param request - the request.
   * @param arrivalStamp - when its head arrived.
   * @param isUnmatched - whether it is answered 599.
   * @returns the log entry.
   */
  private toRecordedRequest(
    session: IScriptedServerSession,
    request: IncomingMessage,
    arrivalStamp: IArrivalStamp,
    isUnmatched: boolean,
  ): IRecordedRequest {
    const { path, rawQuery } = this.splitRequestTarget(request);
    const headers: Record<string, string> = {};
    for (const [name, values] of Object.entries(request.headersDistinct)) {
      headers[name] = (values ?? []).join(', ');
    }
    return {
      method: request.method ?? '',
      path,
      rawQuery,
      ...this.requestBodyReaderService.emptyBody,
      headers,
      ...arrivalStamp,
      respondedAtMs: null,
      connectionIndex: session.connectionIndexBySocket.get(request.socket) ?? -1,
      isUnmatched,
      responseEnd: null,
      chunksWritten: 0,
      webSocketMessages: null,
      closeCode: null,
    };
  }

  /**
   * Splits the request target at its first `?`, keeping both halves exactly as sent.
   *
   * @param request - the request.
   * @returns the pathname and the raw query.
   */
  private splitRequestTarget(request: IncomingMessage): IRequestTarget {
    const target = request.url ?? '';
    const queryStart = target.indexOf('?');
    if (queryStart === -1) {
      return { path: target, rawQuery: '' };
    }
    return { path: target.slice(0, queryStart), rawQuery: target.slice(queryStart + 1) };
  }

  /**
   * Carries out a scripted action: answers at once, answers after `delayMs`, streams `chunks`, writes
   * nothing (`hang`), or ends the connection without an answer (`resetSocket`, `refuse`).
   *
   * @param session - the server's state, which tracks the `delayHeaders` and `chunks` timers.
   * @param slot - the request's index in the log, where `chunks` records how the response ended.
   * @param response - where the answer goes; its request's socket is what `resetSocket` and `refuse` end.
   * @param scriptedResponse - the action to carry out.
   *
   * @remarks
   * The actions are a record keyed by every `ScriptedAction`, so a new action fails to compile until it
   * has an entry, as an exhaustive `switch` would, without one branch per action in this method.
   */
  private answer(
    session: IScriptedServerSession,
    slot: number,
    response: ServerResponse,
    scriptedResponse: IScriptedResponse,
  ): void {
    // Every action that answers at once is stamped here, in the same synchronous step as its first
    // write or its reset; `delayHeaders` is stamped when its timer writes, `hang` and `webSocket` never.
    if (!unstampedAnswerActions.has(scriptedResponse.action)) {
      this.scriptedServerSessionService.stampResponse(session, slot);
    }
    const actions: Record<ScriptedAction, () => void> = {
      [ScriptedAction.hang]: () => undefined,
      // Sends an RST, so the client sees ECONNRESET.
      [ScriptedAction.resetSocket]: () => response.req.socket.resetAndDestroy(),
      // Closes once the request has been read, with a FIN and no answer (builder's call H-3, D83).
      [ScriptedAction.refuse]: () => response.req.socket.destroy(),
      [ScriptedAction.delayHeaders]: () => {
        this.writeResponseLater(session, slot, response, scriptedResponse);
      },
      [ScriptedAction.chunks]: () => {
        this.writeChunks(session, slot, response, scriptedResponse);
      },
      [ScriptedAction.binary]: () => {
        void this.scriptedResponseWriterService.writeBinary(response, scriptedResponse);
      },
      [ScriptedAction.respond]: () => {
        this.scriptedResponseWriterService.writeResponse(response, scriptedResponse);
      },
      // Never reached: `handleRequest` answers a plain request that draws `webSocket` as unmatched.
      [ScriptedAction.webSocket]: () => undefined,
    };
    actions[scriptedResponse.action]();
  }

  /**
   * Writes the response after the scripted delay, unless `stop` clears the timer first.
   *
   * @param session - the server's state, which tracks the pending timer.
   * @param slot - the request's index in the log, where the answer's stamp goes.
   * @param response - where the answer goes.
   * @param scriptedResponse - a `delayHeaders` action.
   */
  private writeResponseLater(
    session: IScriptedServerSession,
    slot: number,
    response: ServerResponse,
    scriptedResponse: IScriptedResponse,
  ): void {
    const timer = setTimeout(() => {
      session.pendingDelayTimers.delete(timer);
      this.scriptedServerSessionService.stampResponse(session, slot);
      this.scriptedResponseWriterService.writeResponse(response, scriptedResponse);
    }, scriptedResponse.delayMs);
    session.pendingDelayTimers.add(timer);
  }

  /**
   * Writes a `chunks` answer: the head with the scripted headers only (no content type is added),
   * the first chunk at once, each later one `chunkDelayMs` after the one before, then the end.
   *
   * @remarks
   * A chunk counts once its write has completed. When the response closes, the log entry at `slot` is
   * replaced, never changed in place, with `finished` when the body had been fully written, else
   * `closedByClient`, and the chunk count so far. A closed response gets no further writes. The close
   * handler resolves a promise held in `pendingResponseEnds` after it writes the entry, which is
   * what `settle` waits for.
   *
   * @param session - the server's state, which tracks the pending chunk timer and response and holds the
   *   log.
   * @param slot - the request's index in the log.
   * @param response - where the answer goes.
   * @param scriptedResponse - a `chunks` action.
   */
  private writeChunks(
    session: IScriptedServerSession,
    slot: number,
    response: ServerResponse,
    scriptedResponse: IScriptedResponse,
  ): void {
    const { chunks = [], chunkDelayMs = 0 } = scriptedResponse;
    let chunksWritten = 0;
    const closed = new Promise<void>((resolve) => {
      response.once('close', () => {
        const responseEnd = response.writableFinished
          ? ResponseEnd.finished
          : ResponseEnd.closedByClient;
        const recordedRequest = session.recordedRequests[slot];
        if (recordedRequest !== undefined) {
          session.recordedRequests[slot] = { ...recordedRequest, responseEnd, chunksWritten };
        }
        session.pendingResponseEnds.delete(closed);
        resolve();
      });
    });
    session.pendingResponseEnds.add(closed);
    response.writeHead(
      scriptedResponse.status ?? unmatchedRequestStatus,
      this.scriptedResponseWriterService.toResponseHeaders(scriptedResponse),
    );
    const writeChunkAt = (index: number): void => {
      if (response.destroyed || response.writableEnded) {
        return;
      }
      const chunk = chunks[index];
      if (chunk === undefined) {
        response.end();
        return;
      }
      response.write(chunk, (error) => {
        chunksWritten += error === undefined || error === null ? 1 : 0;
      });
      const isLast = index === chunks.length - 1;
      const timer = setTimeout(
        () => {
          session.pendingDelayTimers.delete(timer);
          writeChunkAt(index + 1);
        },
        isLast ? 0 : chunkDelayMs,
      );
      session.pendingDelayTimers.add(timer);
    };
    writeChunkAt(0);
  }

  /**
   * Waits for every open `chunks` response and accepted WebSocket to close, or for the timeout.
   *
   * @param session - the server's state, whose `pendingResponseEnds` are awaited.
   * @param timeoutMs - the longest to wait.
   * @returns `true` once every one has closed and logged its end, `false` on timeout. The timer
   *   is always cleared, so it never keeps the process alive.
   */
  private async settleOpenResponses(
    session: IScriptedServerSession,
    timeoutMs: number,
  ): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => {
        resolve(false);
      }, timeoutMs);
    });
    try {
      return await Promise.race([
        Promise.all(session.pendingResponseEnds).then(() => true),
        timedOut,
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Closes the session, which stops its timers and ends every accepted WebSocket, drops every open
   * connection, including a `hang` socket, then closes the server.
   *
   * @param server - the server to close.
   * @param session - the server's state, closed through the session service.
   * @returns resolves once it has closed.
   */
  private closeServer(server: Server, session: IScriptedServerSession): Promise<void> {
    this.scriptedServerSessionService.closeSession(session);
    server.closeAllConnections();
    return new Promise((resolve, reject) => {
      server.close((error) => {
        if (error === undefined) {
          resolve();
          return;
        }
        reject(error);
      });
    });
  }
}
