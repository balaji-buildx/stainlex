import {
  createServer,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { text } from 'node:stream/consumers';

import {
  scriptedServerHost,
  unmatchedRequestBody,
  unmatchedRequestStatus,
} from '../constants/scripted-server.constant.js';
import { ResponseEnd } from '../enums/response-end.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IRequestTarget } from '../interfaces/i-request-target.js';
import type { IScriptedResponse } from '../interfaces/i-scripted-response.js';
import type { IScriptedRoute } from '../interfaces/i-scripted-route.js';
import type { IScriptedServerHandle } from '../interfaces/i-scripted-server-handle.js';
import type { IScriptedServerSession } from '../interfaces/i-scripted-server-session.js';
import type { IMonotonicClock } from '../ports/monotonic-clock.port.js';
import type { IScriptedServer } from '../ports/scripted-server.port.js';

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
 */
export class NodeScriptedServer implements IScriptedServer {
  /**
   * @param monotonicClock - stamps each request's arrival.
   */
  constructor(private readonly monotonicClock: IMonotonicClock) {}

  /**
   * Starts a server on `127.0.0.1:0` for the given routes.
   *
   * @param routes - the scenario's routes; read, never changed.
   * @returns the running server's handle, once it is listening.
   */
  async start(routes: readonly IScriptedRoute[]): Promise<IScriptedServerHandle> {
    const session: IScriptedServerSession = {
      routes,
      usedResponseCounts: routes.map(() => 0),
      recordedRequests: [],
      connectionCount: 0,
      connectionIndexBySocket: new WeakMap<Socket, number>(),
      pendingDelayTimers: new Set<NodeJS.Timeout>(),
      pendingChunkResponses: new Set<Promise<void>>(),
    };
    const server = createServer((request, response) => {
      this.handleRequest(session, request, response);
    });
    server.on('connection', (socket: Socket) => {
      session.connectionIndexBySocket.set(socket, session.connectionCount);
      session.connectionCount += 1;
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, scriptedServerHost, resolve);
    });
    // A server listening on a TCP host always reports an `AddressInfo`, never a pipe name or null.
    const { port } = server.address() as AddressInfo;
    let stopping: Promise<void> | undefined;
    return {
      origin: `http://${scriptedServerHost}:${port}`,
      listRecordedRequests: () => [...session.recordedRequests],
      settle: (timeoutMs) => this.settleChunkResponses(session, timeoutMs),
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
    const receivedAtMs = this.monotonicClock.nowMs();
    const scriptedResponse = this.takeScriptedResponse(session, request);
    const isUnmatched = scriptedResponse === undefined;
    const recordedRequest = this.toRecordedRequest(session, request, receivedAtMs, isUnmatched);
    const slot = session.recordedRequests.push(recordedRequest) - 1;
    // A client that aborts mid-body leaves nothing to answer; its request stays logged, body empty.
    void text(request).then(
      (body) => {
        session.recordedRequests[slot] = { ...recordedRequest, body };
        this.answer(session, slot, response, scriptedResponse ?? unmatchedResponse);
      },
      () => undefined,
    );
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
   * @param receivedAtMs - its arrival stamp.
   * @param isUnmatched - whether it is answered 599.
   * @returns the log entry.
   */
  private toRecordedRequest(
    session: IScriptedServerSession,
    request: IncomingMessage,
    receivedAtMs: number,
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
      body: '',
      headers,
      receivedAtMs,
      connectionIndex: session.connectionIndexBySocket.get(request.socket) ?? -1,
      isUnmatched,
      responseEnd: null,
      chunksWritten: 0,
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
   */
  private answer(
    session: IScriptedServerSession,
    slot: number,
    response: ServerResponse,
    scriptedResponse: IScriptedResponse,
  ): void {
    switch (scriptedResponse.action) {
      case ScriptedAction.hang:
        return;
      case ScriptedAction.resetSocket:
        // Sends an RST, so the client sees ECONNRESET.
        response.req.socket.resetAndDestroy();
        return;
      case ScriptedAction.refuse:
        // Closes once the request has been read, with a FIN and no answer (builder's call H-3, D83).
        response.req.socket.destroy();
        return;
      case ScriptedAction.delayHeaders:
        this.writeResponseLater(session, response, scriptedResponse);
        return;
      case ScriptedAction.chunks:
        this.writeChunks(session, slot, response, scriptedResponse);
        return;
      case ScriptedAction.respond:
        this.writeResponse(response, scriptedResponse);
    }
  }

  /**
   * Writes the response after the scripted delay, unless `stop` clears the timer first.
   *
   * @param session - the server's state, which tracks the pending timer.
   * @param response - where the answer goes.
   * @param scriptedResponse - a `delayHeaders` action.
   */
  private writeResponseLater(
    session: IScriptedServerSession,
    response: ServerResponse,
    scriptedResponse: IScriptedResponse,
  ): void {
    const timer = setTimeout(() => {
      session.pendingDelayTimers.delete(timer);
      this.writeResponse(response, scriptedResponse);
    }, scriptedResponse.delayMs);
    session.pendingDelayTimers.add(timer);
  }

  /**
   * Writes the status, headers and body, with `connection: close`.
   *
   * @param response - where the answer goes.
   * @param scriptedResponse - what to send. `rawBody` goes as written; `body` as JSON, with
   *   `content-type: application/json` unless the scripted headers name a content type.
   */
  private writeResponse(response: ServerResponse, scriptedResponse: IScriptedResponse): void {
    const headers = this.toResponseHeaders(scriptedResponse);
    let payload = scriptedResponse.rawBody;
    if (payload === undefined && scriptedResponse.body !== undefined) {
      payload = JSON.stringify(scriptedResponse.body);
      const namesContentType = Object.keys(headers).some(
        (name) => name.toLowerCase() === 'content-type',
      );
      if (!namesContentType) {
        headers['content-type'] = 'application/json';
      }
    }
    // The loader requires `status` on `respond` and `delayHeaders`; 599 marks a hand-built route without one.
    response.writeHead(scriptedResponse.status ?? unmatchedRequestStatus, headers).end(payload);
  }

  /**
   * Copies the scripted headers and adds `connection: close`.
   *
   * @param scriptedResponse - the action whose headers are sent.
   * @returns the headers to write; a scripted `connection` header, in any case, is dropped.
   */
  private toResponseHeaders(scriptedResponse: IScriptedResponse): OutgoingHttpHeaders {
    const headers: OutgoingHttpHeaders = {};
    for (const [name, value] of Object.entries(scriptedResponse.headers ?? {})) {
      if (name.toLowerCase() !== 'connection') {
        headers[name] = value;
      }
    }
    headers.connection = 'close';
    return headers;
  }

  /**
   * Writes a `chunks` answer: the head with the scripted headers only (no content type is added),
   * the first chunk at once, each later one `chunkDelayMs` after the one before, then the end.
   *
   * @remarks
   * A chunk counts once its write has completed. When the response closes, the log entry at `slot` is
   * replaced, never changed in place, with `finished` when the body had been fully written, else
   * `closedByClient`, and the chunk count so far. A closed response gets no further writes. The close
   * handler resolves a promise held in `pendingChunkResponses` after it writes the entry, which is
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
        session.pendingChunkResponses.delete(closed);
        resolve();
      });
    });
    session.pendingChunkResponses.add(closed);
    response.writeHead(
      scriptedResponse.status ?? unmatchedRequestStatus,
      this.toResponseHeaders(scriptedResponse),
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
   * Waits for every open `chunks` response to close, or for the timeout.
   *
   * @param session - the server's state, whose `pendingChunkResponses` are awaited.
   * @param timeoutMs - the longest to wait.
   * @returns `true` once every response has closed and logged its end, `false` on timeout. The timer
   *   is always cleared, so it never keeps the process alive.
   */
  private async settleChunkResponses(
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
        Promise.all(session.pendingChunkResponses).then(() => true),
        timedOut,
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Cancels the pending `delayHeaders` timers, drops every open connection, including a `hang`
   * socket, then closes the server.
   *
   * @param server - the server to close.
   * @param session - the server's state, whose pending timers are cleared.
   * @returns resolves once it has closed.
   */
  private closeServer(server: Server, session: IScriptedServerSession): Promise<void> {
    for (const timer of session.pendingDelayTimers) {
      clearTimeout(timer);
    }
    session.pendingDelayTimers.clear();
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
