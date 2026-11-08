import { describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient } from '../client-base';
import { StainlexError } from './error';
import {
  WebSocketConnection,
  WebSocketError,
  type ReconnectingEvent,
  type ReconnectingOverrides,
  type WebSocketConnectionOptions,
  type WebSocketStreamMessage,
} from './websocket';
import {
  WebSocketReadyState,
  type WebSocketLike,
  type WebSocketSocketListeners,
} from '../internal/ws/socket';

type ClientEvent = { type: 'say'; text?: string };
type ServerEvent = { type: 'hello' } | { type: 'ack'; id: number };
type ConnectQuery = { model?: string };

/** A socket the test opens, drops and closes by hand. */
class FakeSocket implements WebSocketLike {
  readyState: number = WebSocketReadyState.CONNECTING;
  readonly sent: string[] = [];
  readonly closeCalls: Array<[number | undefined, string | undefined]> = [];

  constructor(
    readonly url: URL,
    readonly headers: Record<string, string>,
    private readonly listeners: WebSocketSocketListeners,
  ) {}

  send(data: string): void {
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    this.closeCalls.push([code, reason]);
  }

  /** Finishes the handshake. */
  open(): void {
    this.readyState = WebSocketReadyState.OPEN;
    this.listeners.onOpen();
  }

  /** Delivers a text frame. */
  receive(text: string): void {
    this.listeners.onMessage(text);
  }

  /** Closes from the server's side, or drops the connection with 1006. */
  drop(code = 1006, reason = ''): void {
    this.readyState = WebSocketReadyState.CLOSED;
    this.listeners.onClose(code, reason);
  }
}

/** A connection over fake sockets, with its reconnect delays recorded and released by hand. */
class TestConnection extends WebSocketConnection<ClientEvent, ServerEvent, 'type', ConnectQuery> {
  readonly sockets: FakeSocket[] = [];
  readonly delays: number[] = [];
  readonly releases: Array<() => void> = [];
  randomValue = 0.5;

  protected openSocket(
    url: URL,
    headers: Record<string, string>,
    listeners: WebSocketSocketListeners,
  ): WebSocketLike {
    const socket = new FakeSocket(url, headers, listeners);
    this.sockets.push(socket);
    return socket;
  }

  protected override sleep(ms: number): Promise<void> {
    this.delays.push(ms);
    return new Promise<void>((resolve) => this.releases.push(resolve));
  }

  protected override random(): number {
    return this.randomValue;
  }
}

/** Lets pending promise callbacks and the connection's async steps run. */
const settle = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

const client = new BaseStainlexClient({
  bearerToken: 'key',
  baseURL: 'http://api.example.invalid/v1',
});

/** A connection under test with the close and error events it reported. */
type ConnectedTest = {
  connection: TestConnection;
  closes: Array<[number, string, ClientEvent[]]>;
  errors: WebSocketError[];
};

/** Opens a connection, waits for its first socket, and records its close and error events. */
async function connect(options: WebSocketConnectionOptions<ConnectQuery> = {}): Promise<ConnectedTest> {
  const connection = new TestConnection(client, '/realtime', 'type', options);
  const closes: Array<[number, string, ClientEvent[]]> = [];
  const errors: WebSocketError[] = [];
  connection.on('close', (code, reason, unsent) => closes.push([code, reason, unsent]));
  connection.on('error', (error) => errors.push(error));
  await settle();
  return { connection, closes, errors };
}

/** Releases the pending reconnect delay and lets the next socket be built. */
async function releaseDelay(connection: TestConnection): Promise<void> {
  connection.releases.shift()?.();
  await settle();
}

const reconnect = (onReconnecting = vi.fn()): WebSocketConnectionOptions<ConnectQuery> => ({
  reconnect: { onReconnecting },
});

describe('WebSocketConnection', () => {
  it('connects to the client URL as ws, with the query and the client headers', async () => {
    const { connection } = await connect({ query: { model: 'a' } });
    const [socket] = connection.sockets;

    expect(socket?.url.toString()).toBe('ws://api.example.invalid/v1/realtime?model=a');
    expect(socket?.headers['authorization']).toBe('Bearer key');
  });

  it("an API-key client's handshake carries its X-Api-Key header", async () => {
    const keyed = new BaseStainlexClient({ apiKey: 'k1', baseURL: 'http://api.example.invalid' });
    const connection = new TestConnection(keyed, '/realtime', 'type');
    await settle();

    expect(connection.sockets[0]?.headers['x-api-key']).toBe('k1');
  });

  it("sends only the credentials the method's __security picks, as an HTTP request does", async () => {
    const both = new BaseStainlexClient({
      apiKey: 'k1',
      bearerToken: 'b1',
      baseURL: 'http://api.example.invalid',
    });
    const picked = new TestConnection(both, '/realtime', 'type', { __security: { bearerAuth: true } });
    const unpicked = new TestConnection(both, '/realtime', 'type');
    await settle();

    expect(picked.sockets[0]?.headers['authorization']).toBe('Bearer b1');
    expect(picked.sockets[0]?.headers['x-api-key']).toBeUndefined();
    expect(unpicked.sockets[0]?.headers['x-api-key']).toBe('k1');
    expect(unpicked.sockets[0]?.headers['authorization']).toBe('Bearer b1');
  });

  it('refuses to open a socket when no __security alternative has its credentials set', async () => {
    const keyed = new BaseStainlexClient({ apiKey: 'k1', baseURL: 'http://api.example.invalid' });
    const connection = new TestConnection(keyed, '/realtime', 'type', {
      __security: { bearerAuth: true },
    });
    const closes: number[] = [];
    connection.on('close', (code) => closes.push(code));
    connection.on('error', () => undefined);
    await settle();
    await settle();

    expect(connection.sockets).toEqual([]);
    expect(closes).toHaveLength(1);
  });

  it('connects to an https base URL as wss', async () => {
    const secure = new BaseStainlexClient({ apiKey: 'key', baseURL: 'https://api.example.invalid' });
    const connection = new TestConnection(secure, '/realtime', 'type');
    await settle();

    expect(connection.sockets[0]?.url.protocol).toBe('wss:');
  });

  it('1006 without a handler closes', async () => {
    const { connection, closes } = await connect();
    connection.sockets[0]?.open();
    connection.sockets[0]?.drop(1006, 'gone');
    await settle();

    expect(closes).toEqual([[1006, 'gone', []]]);
    expect(connection.sockets).toHaveLength(1);
  });

  it('1006 with a handler reconnects once', async () => {
    const onReconnecting = vi.fn();
    const { connection, closes } = await connect(reconnect(onReconnecting));
    const reconnected = vi.fn();
    connection.on('reconnected', reconnected);
    connection.sockets[0]?.open();

    connection.sockets[0]?.drop(1006);
    await releaseDelay(connection);
    connection.sockets[1]?.open();

    expect(onReconnecting).toHaveBeenCalledOnce();
    expect(connection.sockets).toHaveLength(2);
    expect(reconnected).toHaveBeenCalledOnce();
    expect(closes).toEqual([]);
  });

  it('1000 never reconnects', async () => {
    const onReconnecting = vi.fn();
    const { connection, closes } = await connect(reconnect(onReconnecting));
    connection.sockets[0]?.open();
    connection.sockets[0]?.drop(1000, 'done');
    await settle();

    expect(onReconnecting).not.toHaveBeenCalled();
    expect(closes).toEqual([[1000, 'done', []]]);
  });

  it('close(code, reason) never reconnects, even with a reconnect code', async () => {
    const { connection, closes } = await connect(reconnect());
    const socket = connection.sockets[0];
    socket?.open();

    connection.close({ code: 1001, reason: 'bye' });
    socket?.drop(1001, 'bye');
    await settle();

    expect(socket?.closeCalls).toEqual([[1001, 'bye']]);
    expect(closes).toEqual([[1001, 'bye', []]]);
    expect(connection.sockets).toHaveLength(1);
  });

  it('close() defaults to 1000', async () => {
    const { connection } = await connect();
    connection.sockets[0]?.open();
    connection.close();

    expect(connection.sockets[0]?.closeCalls).toEqual([[1000, 'OK']]);
  });

  it('close() during the reconnect delay closes at once and opens nothing more', async () => {
    const { connection, closes } = await connect(reconnect());
    connection.sockets[0]?.open();
    connection.sockets[0]?.drop(1006);
    await settle();

    connection.close();
    await releaseDelay(connection);

    expect(closes).toEqual([[1000, 'OK', []]]);
    expect(connection.sockets).toHaveLength(1);
  });

  it('a send before the socket opens is delivered after open', async () => {
    const { connection } = await connect();
    connection.send({ type: 'say', text: 'early' });
    connection.sockets[0]?.open();

    expect(connection.sockets[0]?.sent).toEqual(['{"type":"say","text":"early"}']);
  });

  it('a send during reconnect is delivered after open', async () => {
    const { connection } = await connect(reconnect());
    connection.sockets[0]?.open();
    connection.sockets[0]?.drop(1006);
    await settle();

    connection.send({ type: 'say', text: 'm1' });
    await releaseDelay(connection);
    expect(connection.sockets[1]?.sent).toEqual([]);
    connection.sockets[1]?.open();

    expect(connection.sockets[0]?.sent).toEqual([]);
    expect(connection.sockets[1]?.sent).toEqual(['{"type":"say","text":"m1"}']);
  });

  it('1 MiB + 1 byte queued discards the message and emits an error', async () => {
    const { connection, errors } = await connect();
    const first: ClientEvent = { type: 'say', text: '' };
    const second: ClientEvent = { type: 'say', text: 'x' };
    const fill = 1_048_576 + 1 - JSON.stringify(first).length - JSON.stringify(second).length;
    first.text = 'a'.repeat(fill);

    connection.send(first);
    connection.send(second);
    connection.sockets[0]?.open();

    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(WebSocketError);
    expect(errors[0]).toBeInstanceOf(StainlexError);
    expect(connection.sockets[0]?.sent).toEqual([JSON.stringify(first)]);
  });

  it('exactly 1 MiB queued is kept', async () => {
    const { connection, errors } = await connect();
    const first: ClientEvent = { type: 'say', text: '' };
    const second: ClientEvent = { type: 'say', text: 'x' };
    first.text = 'a'.repeat(1_048_576 - JSON.stringify(first).length - JSON.stringify(second).length);

    connection.send(first);
    connection.send(second);
    connection.sockets[0]?.open();

    expect(errors).toEqual([]);
    expect(connection.sockets[0]?.sent).toHaveLength(2);
  });

  it('hands the unsent messages to close', async () => {
    const { connection, closes } = await connect();
    connection.send({ type: 'say' });
    connection.sockets[0]?.drop(1006);

    expect(closes).toEqual([[1006, '', [{ type: 'say' }]]]);
  });

  it('dispatches a server event to its type handler and to `event`', async () => {
    const { connection } = await connect();
    const onAck = vi.fn();
    const onEvent = vi.fn();
    connection.on('ack', onAck);
    connection.on('event', onEvent);
    connection.sockets[0]?.open();

    connection.sockets[0]?.receive('{"type":"ack","id":7}');

    expect(onAck).toHaveBeenCalledWith({ type: 'ack', id: 7 });
    expect(onEvent).toHaveBeenCalledWith({ type: 'ack', id: 7 });
  });

  it('reports a message that is not JSON as an error', async () => {
    const { connection, errors } = await connect();
    connection.sockets[0]?.open();
    connection.sockets[0]?.receive('not json');

    expect(errors.map((error) => error.message)).toEqual(['could not parse a message as JSON']);
  });

  it('handlers then iteration throws', async () => {
    const { connection } = await connect();

    expect(() => connection[Symbol.asyncIterator]()).toThrow(StainlexError);
  });

  it('iteration then handlers throws', () => {
    const connection = new TestConnection(client, '/realtime', 'type');
    connection.stream();

    expect(() => connection.on('hello', vi.fn())).toThrow(StainlexError);
  });

  it('iterates the server events and ends with the close', async () => {
    const connection = new TestConnection(client, '/realtime', 'type');
    const iterator = connection[Symbol.asyncIterator]();
    await settle();
    connection.sockets[0]?.open();
    connection.sockets[0]?.receive('{"type":"hello"}');
    connection.sockets[0]?.drop(1000, 'done');

    const received: Array<WebSocketStreamMessage<ClientEvent, ServerEvent, ConnectQuery>> = [];
    for await (const message of { [Symbol.asyncIterator]: (): typeof iterator => iterator }) {
      received.push(message);
    }

    expect(received).toEqual([
      { type: 'message', message: { type: 'hello' } },
      { type: 'close', code: 1000, reason: 'done', unsent: [] },
    ]);
  });

  it('the handler can override the query', async () => {
    const events: Array<ReconnectingEvent<ConnectQuery>> = [];
    const onReconnecting = (event: ReconnectingEvent<ConnectQuery>): ReconnectingOverrides<ConnectQuery> => {
      events.push(event);
      return { parameters: { model: 'b' } };
    };
    const { connection } = await connect({ query: { model: 'a' }, reconnect: { onReconnecting } });
    connection.sockets[0]?.open();
    connection.sockets[0]?.drop(1012);
    await releaseDelay(connection);

    expect(events).toEqual([
      { attempt: 1, maxAttempts: 5, delay: 438, closeCode: 1012, parameters: { model: 'a' } },
    ]);
    expect(connection.sockets[1]?.url.toString()).toBe('ws://api.example.invalid/v1/realtime?model=b');
  });

  it('the handler can abort, closing with the code that started the reconnect', async () => {
    const { connection, closes } = await connect(reconnect(vi.fn(() => ({ abort: true as const }))));
    connection.sockets[0]?.open();
    connection.sockets[0]?.drop(1011);
    await settle();

    expect(closes).toEqual([[1011, 'reconnect aborted by handler', []]]);
    expect(connection.delays).toEqual([]);
  });

  it('a handler that throws closes the connection and reports the error', async () => {
    const { connection, closes, errors } = await connect(
      reconnect(
        vi.fn(() => {
          throw new Error('boom');
        }),
      ),
    );
    connection.sockets[0]?.drop(1006);
    await settle();

    expect(closes).toEqual([[1006, 'onReconnecting threw', []]]);
    expect(errors.map((error) => error.message)).toEqual(['onReconnecting threw']);
  });

  it("delays fall in F12's bands", async () => {
    const delaysAt = async (randomValue: number): Promise<number[]> => {
      const { connection } = await connect({ reconnect: { onReconnecting: vi.fn(), maxRetries: 6 } });
      connection.randomValue = randomValue;
      connection.sockets[0]?.drop(1006);
      await settle();
      for (let attempt = 1; attempt <= 6; attempt++) {
        await releaseDelay(connection);
        connection.sockets[connection.sockets.length - 1]?.drop(1006);
        await settle();
      }
      return connection.delays;
    };

    expect(await delaysAt(0)).toEqual([375, 750, 1500, 3000, 6000, 6000]);
    expect(await delaysAt(0.999999)).toEqual([500, 1000, 2000, 4000, 8000, 8000]);
  });

  it('past maxRetries the connection closes with the last code', async () => {
    const { connection, closes, errors } = await connect(reconnect());
    connection.sockets[0]?.drop(1006);
    await settle();
    for (let attempt = 1; attempt <= 5; attempt++) {
      await releaseDelay(connection);
      connection.sockets[connection.sockets.length - 1]?.drop(attempt === 5 ? 1013 : 1006);
      await settle();
    }

    expect(connection.sockets).toHaveLength(6);
    expect(closes).toEqual([[1013, 'reconnect failed after 5 attempts', []]]);
    expect(errors.map((error) => error.message)).toEqual([
      'reconnect failed after 5 attempts (close code 1013)',
    ]);
  });

  it('an attempt that closes with a code outside the reconnect codes stops retrying', async () => {
    const { connection, closes, errors } = await connect(reconnect());
    connection.sockets[0]?.drop(1006);
    await releaseDelay(connection);
    connection.sockets[1]?.drop(1008, 'policy');
    await settle();

    expect(connection.sockets).toHaveLength(2);
    expect(connection.delays).toHaveLength(1);
    expect(closes).toEqual([[1008, 'reconnect stopped', []]]);
    expect(errors.map((error) => error.message)).toEqual([
      'reconnect stopped: close code 1008 does not allow a reconnect',
    ]);
  });

  it('a reconnecting listener that throws is reported and the reconnect goes on', async () => {
    const { connection, errors } = await connect(reconnect());
    connection.on('reconnecting', () => {
      throw new Error('listener broke');
    });
    connection.sockets[0]?.drop(1006);
    await releaseDelay(connection);
    connection.sockets[1]?.open();

    expect(connection.sockets).toHaveLength(2);
    expect(errors.map((error) => error.message)).toEqual(['a reconnecting listener threw']);
  });

  it('close() inside onReconnecting announces no reconnect after the close', async () => {
    const events: string[] = [];
    const holder: { connection: TestConnection | null } = { connection: null };
    const { connection } = await connect(
      reconnect(
        vi.fn(() => {
          holder.connection?.close();
        }),
      ),
    );
    holder.connection = connection;
    connection.on('close', () => events.push('close'));
    connection.on('reconnecting', () => events.push('reconnecting'));
    connection.sockets[0]?.drop(1006);
    await settle();

    expect(events).toEqual(['close']);
    expect(connection.delays).toEqual([]);
  });

  it('maxRetries 0 never reconnects', async () => {
    const { connection, closes } = await connect({ reconnect: { onReconnecting: vi.fn(), maxRetries: 0 } });
    connection.sockets[0]?.drop(1006);
    await settle();

    expect(closes).toEqual([[1006, '', []]]);
  });

  it('ignores a late close from a socket it has replaced', async () => {
    const { connection, closes } = await connect(reconnect());
    connection.sockets[0]?.drop(1006);
    await releaseDelay(connection);
    connection.sockets[1]?.open();

    connection.sockets[0]?.drop(1006);
    await settle();

    expect(closes).toEqual([]);
    expect(connection.sockets).toHaveLength(2);
  });
});
