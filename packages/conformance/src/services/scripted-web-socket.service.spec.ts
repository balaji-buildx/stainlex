import { connect } from 'node:net';

import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, describe, expect, it } from 'vitest';
import { type RawData, WebSocket } from 'ws';

import { createConformanceModule } from '../conformance.module.js';
import { responseSettleTimeoutMs } from '../constants/gap-tolerance.constant.js';
import { unmatchedRequestStatus } from '../constants/scripted-server.constant.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IScriptedRoute } from '../interfaces/i-scripted-route.js';
import type { IScriptedServerHandle } from '../interfaces/i-scripted-server-handle.js';
import type { IWebSocketExchange } from '../interfaces/i-web-socket-exchange.js';
import type { IWebSocketStep } from '../interfaces/i-web-socket-step.js';

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  // This spec runs no driver; a scenario run would reject.
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);
const runningHandles: IScriptedServerHandle[] = [];

afterEach(async () => {
  await Promise.all(runningHandles.splice(0).map((handle) => handle.stop()));
});

/**
 * Starts a scripted server and registers its handle for `afterEach` to stop.
 *
 * @param routes - the scripted routes.
 * @returns the running handle.
 */
async function startScripted(routes: IScriptedRoute[]): Promise<IScriptedServerHandle> {
  const handle = await scriptedServer.start(routes);
  runningHandles.push(handle);
  return handle;
}

/**
 * Builds a `GET /rt` route whose one response is a `webSocket` action with the given steps.
 *
 * @param steps - the server's steps.
 * @returns the route.
 */
function webSocketRoute(...steps: IWebSocketStep[]): IScriptedRoute {
  return {
    method: 'GET',
    path: '/rt',
    responses: [{ action: ScriptedAction.webSocket, webSocket: steps }],
  };
}

/**
 * Decodes one message as UTF-8.
 *
 * @param data - the message as `ws` delivers it.
 * @returns its text.
 */
function toText(data: RawData): string {
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString('utf8');
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString('utf8');
  }
  return data.toString('utf8');
}

/**
 * Opens a WebSocket client and collects what the server sends until the socket closes.
 *
 * @param url - where to connect.
 * @param onOpen - what the client does once open.
 * @param onMessage - what the client does after each message is collected.
 * @returns the messages and the close code the client saw.
 */
function exchange(
  url: string,
  onOpen: (socket: WebSocket) => void,
  onMessage: (socket: WebSocket) => void = () => undefined,
): Promise<IWebSocketExchange> {
  const socket = new WebSocket(url);
  const received: string[] = [];
  socket.on('open', () => {
    onOpen(socket);
  });
  socket.on('message', (data: RawData) => {
    received.push(toText(data));
    onMessage(socket);
  });
  return new Promise((resolve, reject) => {
    socket.on('error', reject);
    socket.on('close', (closeCode) => {
      resolve({ received, closeCode });
    });
  });
}

/**
 * Opens a WebSocket client and waits for it to be open.
 *
 * @param url - where to connect.
 * @returns the open socket.
 */
async function openSocket(url: string): Promise<WebSocket> {
  const socket = new WebSocket(url);
  await new Promise((resolve) => socket.once('open', resolve));
  return socket;
}

/**
 * Turns the server's `http://` origin into its `ws://` origin.
 *
 * @param handle - the running server.
 * @returns the WebSocket origin.
 */
function webSocketOrigin(handle: IScriptedServerHandle): string {
  return handle.origin.replace(/^http:/, 'ws:');
}

describe('the scripted WebSocket server', () => {
  it('a session sends {type: ping} and receives {type: pong}, both recorded', async () => {
    const handle = await startScripted([
      webSocketRoute({ receive: 1 }, { send: { type: 'pong' } }),
    ]);

    const seen = await exchange(
      `${webSocketOrigin(handle)}/rt?k=1`,
      (socket) => {
        socket.send(JSON.stringify({ type: 'ping' }));
      },
      (socket) => {
        socket.close(1000);
      },
    );

    expect(await handle.settle(responseSettleTimeoutMs)).toBe(true);
    expect(seen).toEqual({ received: ['{"type":"pong"}'], closeCode: 1000 });
    const [recorded] = handle.listRecordedRequests();
    expect(recorded).toMatchObject({
      method: 'GET',
      path: '/rt',
      rawQuery: 'k=1',
      isUnmatched: false,
      webSocketMessages: [{ type: 'ping' }],
      closeCode: 1000,
    });
    expect(recorded?.headers.upgrade).toBe('websocket');
  });

  it('terminate makes the client see 1006', async () => {
    const handle = await startScripted([
      webSocketRoute({ send: { type: 'hello' } }, { terminate: true }),
    ]);

    const seen = await exchange(`${webSocketOrigin(handle)}/rt`, () => undefined);

    expect(seen).toEqual({ received: ['{"type":"hello"}'], closeCode: 1006 });
    expect(await handle.settle(responseSettleTimeoutMs)).toBe(true);
    expect(handle.listRecordedRequests()[0]).toMatchObject({
      webSocketMessages: [],
      closeCode: 1006,
    });
  });

  it('close 1000 is recorded as closeCode 1000', async () => {
    const handle = await startScripted([webSocketRoute({ close: 1000 })]);

    const seen = await exchange(`${webSocketOrigin(handle)}/rt`, () => undefined);

    expect(seen.closeCode).toBe(1000);
    expect(await handle.settle(responseSettleTimeoutMs)).toBe(true);
    expect(handle.listRecordedRequests()[0]?.closeCode).toBe(1000);
  });

  it('receive counts the messages that arrived before the step began (extra)', async () => {
    const handle = await startScripted([
      webSocketRoute({ send: 'ready' }, { receive: 2 }, { send: 'done' }, { close: 1000 }),
    ]);

    const seen = await exchange(`${webSocketOrigin(handle)}/rt`, (socket) => {
      socket.send('1');
      socket.send('not json');
    });

    expect(seen.received).toEqual(['"ready"', '"done"']);
    expect(await handle.settle(responseSettleTimeoutMs)).toBe(true);
    expect(handle.listRecordedRequests()[0]?.webSocketMessages).toEqual([1, 'not json']);
  });

  it('settle waits for an open WebSocket to close, then the log has its close code (extra)', async () => {
    const handle = await startScripted([webSocketRoute()]);
    const socket = await openSocket(`${webSocketOrigin(handle)}/rt`);

    const settling = handle.settle(responseSettleTimeoutMs);
    socket.close(4000);

    expect(await settling).toBe(true);
    expect(handle.listRecordedRequests()[0]?.closeCode).toBe(4000);
  });

  it('settle resolves false at the timeout while a WebSocket stays open (extra)', async () => {
    const handle = await startScripted([webSocketRoute()]);
    await openSocket(`${webSocketOrigin(handle)}/rt`);

    expect(await handle.settle(50)).toBe(false);
    expect(handle.listRecordedRequests()[0]?.closeCode).toBeNull();
  });

  it('stop resolves with a WebSocket still open (extra)', async () => {
    const handle = await startScripted([webSocketRoute()]);
    await openSocket(`${webSocketOrigin(handle)}/rt`);

    await handle.stop();

    expect(await handle.settle(responseSettleTimeoutMs)).toBe(true);
    expect(handle.listRecordedRequests()[0]?.closeCode).toBe(1006);
  });

  it('an upgrade whose next response is not webSocket gets 599 and is recorded as unmatched (extra)', async () => {
    const handle = await startScripted([
      { method: 'GET', path: '/rt', responses: [{ action: ScriptedAction.respond, status: 200 }] },
    ]);
    const socket = new WebSocket(`${webSocketOrigin(handle)}/rt`);
    socket.on('error', () => undefined);

    const status = await new Promise<number | undefined>((resolve) => {
      socket.on('unexpected-response', (_request, response) => {
        resolve(response.statusCode);
      });
    });

    expect(status).toBe(unmatchedRequestStatus);
    expect(handle.listRecordedRequests()[0]).toMatchObject({
      isUnmatched: true,
      webSocketMessages: null,
      closeCode: null,
    });
  });

  it('stop resolves while a raw client that got the 599 upgrade answer never closes its side', async () => {
    const handle = await startScripted([
      { method: 'GET', path: '/rt', responses: [{ action: ScriptedAction.respond, status: 200 }] },
    ]);
    const { hostname, port } = new URL(handle.origin);
    // Half-open: the client never ends its side, even after the server's FIN.
    const socket = connect({ host: hostname, port: Number(port), allowHalfOpen: true });
    socket.on('error', () => undefined);
    const answer = new Promise<string>((resolve) => {
      socket.once('data', (data: Buffer) => {
        resolve(data.toString('latin1'));
      });
    });
    socket.write(
      [
        'GET /rt HTTP/1.1',
        `Host: ${hostname}:${port}`,
        'Connection: Upgrade',
        'Upgrade: websocket',
        'Sec-WebSocket-Version: 13',
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        '',
        '',
      ].join('\r\n'),
    );
    expect(await answer).toMatch(/^HTTP\/1\.1 599 /);

    const stopped = await Promise.race([
      handle.stop().then(() => 'stopped'),
      new Promise<string>((resolve) => setTimeout(() => resolve('still open'), 2000)),
    ]);

    expect(stopped).toBe('stopped');
    socket.destroy();
  });

  it('a plain GET that draws a webSocket response gets 599 and is recorded as unmatched (extra)', async () => {
    const handle = await startScripted([webSocketRoute()]);

    const response = await fetch(`${handle.origin}/rt`);

    expect(response.status).toBe(unmatchedRequestStatus);
    expect(handle.listRecordedRequests()[0]).toMatchObject({
      isUnmatched: true,
      webSocketMessages: null,
      closeCode: null,
    });
  });
});
