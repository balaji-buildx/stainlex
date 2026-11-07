import type { BaseStainlexClient } from '../client';
import { StainlexError } from './error';
import type { SecurityRequirement } from '../internal/request-options';
import { sleep } from '../internal/utils/sleep';
import { isReconnectCloseCode } from '../internal/ws/close-codes';
import { SendQueue } from '../internal/ws/send-queue';
import {
  WebSocketReadyState,
  type WebSocketLike,
  type WebSocketMessageData,
  type WebSocketSocketListeners,
} from '../internal/ws/socket';

/** Reconnect defaults: five attempts, the first after half a second, none later than eight. */
const DEFAULT_MAX_RETRIES = 5;
const DEFAULT_INITIAL_DELAY_MS = 500;
const DEFAULT_MAX_DELAY_MS = 8000;

/** The close code and reason `close()` uses when it is given none. */
const DEFAULT_CLOSE_CODE = 1000;
const DEFAULT_CLOSE_REASON = 'OK';

/**
 * The close code reported when no socket could be opened at all, so none closed: abnormal closure,
 * the code RFC 6455 reserves for a connection that ended without a close frame.
 */
const NO_SOCKET_CLOSE_CODE = 1006;

/** The listener names that are not server event types, so a server event of one of these types is only an `event`. */
const lifecycleListenerNames: ReadonlySet<string> = new Set([
  'event',
  'error',
  'close',
  'reconnecting',
  'reconnected',
]);

/**
 * An error on a WebSocket connection: a failed send, a full send queue, a message that could not be
 * read, a socket error, or a reconnect that gave up. It is reported as an `error` event, never thrown.
 */
export class WebSocketError extends StainlexError {}

/** What the `onReconnecting` handler is told before each reconnect attempt. */
export type ReconnectingEvent<Query> = {
  /** Which attempt this is, counting from 1. */
  readonly attempt: number;
  /** How many attempts will be made at most. */
  readonly maxAttempts: number;
  /** How long, in milliseconds, the connection waits before this attempt. */
  readonly delay: number;
  /** The close code that started the reconnect, or that the last attempt failed with. */
  readonly closeCode: number;
  /** The query the attempt will connect with, unless the handler overrides it. */
  readonly parameters: Query | undefined;
};

/**
 * What the `onReconnecting` handler may return: new query parameters for the next attempt, `undefined`
 * among them to clear the query, or `{ abort: true }` to stop reconnecting. Returning nothing keeps the
 * query as it is.
 */
export type ReconnectingOverrides<Query> = { parameters?: Query | undefined } | { abort: true };

/** How a connection reconnects after a socket closes with a reconnect code. */
export type WebSocketReconnectOptions<Query> = {
  /**
   * Called before each reconnect attempt. Reconnection happens only when this is given.
   */
  onReconnecting(event: ReconnectingEvent<Query>): ReconnectingOverrides<Query> | void;

  /**
   * The most reconnect attempts after one close. `0` turns reconnection off.
   *
   * @default 5
   */
  maxRetries?: number;

  /**
   * The delay before the first attempt, in milliseconds. It doubles with each attempt.
   *
   * @default 500
   */
  initialDelay?: number;

  /**
   * The longest delay between attempts, in milliseconds.
   *
   * @default 8000
   */
  maxDelay?: number;
};

/** The options of a WebSocket connection. */
export type WebSocketConnectionOptions<Query> = {
  /** The query parameters of the handshake. */
  query?: Query | undefined;

  /**
   * Reconnect automatically when the socket closes with 1001, 1005, 1006, 1011, 1012, 1013 or 1015.
   * Without it, any close ends the connection.
   */
  reconnect?: WebSocketReconnectOptions<Query> | null | undefined;

  /**
   * The most UTF-8 bytes of messages held while the socket is connecting or reconnecting. A message
   * past it is discarded and reported as an `error` event.
   *
   * @default 1048576
   */
  maxQueueSize?: number | undefined;

  /**
   * @internal
   * The credentials the handshake may send, written by the SDK for each WebSocket class as it writes
   * an HTTP method's: one requirement, or several tried in order. Without it, every credential the
   * client has is sent.
   */
  __security?: SecurityRequirement | readonly SecurityRequirement[];
};

/** The code and reason `close()` closes with. */
export type WebSocketCloseOptions = { code: number; reason: string };

/** What iterating a connection yields: its server events and what happens to it, ending with `close`. */
export type WebSocketStreamMessage<ClientEvent, ServerEvent, Query> =
  | { type: 'message'; message: ServerEvent }
  | { type: 'error'; error: WebSocketError }
  | { type: 'reconnecting'; reconnect: ReconnectingEvent<Query> }
  | { type: 'reconnected' }
  | { type: 'close'; code: number; reason: string; unsent: ClientEvent[] };

/** The listeners of a connection that are not a server event type. */
export type WebSocketLifecycleListeners<ClientEvent, ServerEvent, Query> = {
  /** Every server event. */
  event: (event: ServerEvent) => void;
  /** An error. With no `error` listener and no iteration, it becomes an unhandled rejection. */
  error: (error: WebSocketError) => void;
  /** The connection closed for good, with the messages that were never sent. */
  close: (code: number, reason: string, unsent: ClientEvent[]) => void;
  /** A reconnect attempt is about to wait and then connect. */
  reconnecting: (event: ReconnectingEvent<Query>) => void;
  /** A reconnect attempt opened a new socket. */
  reconnected: () => void;
};

/** The server event types that have a listener of their own: every one but a lifecycle name. */
type ServerEventType<ServerEvent, Discriminator extends keyof ServerEvent> = Exclude<
  Extract<ServerEvent[Discriminator], string>,
  keyof WebSocketLifecycleListeners<never, never, never>
>;

/** Every listener of a connection: the lifecycle ones and one per server event type. */
export type WebSocketListeners<
  ClientEvent,
  ServerEvent,
  Discriminator extends keyof ServerEvent,
  Query,
> = WebSocketLifecycleListeners<ClientEvent, ServerEvent, Query> & {
  [Type in ServerEventType<ServerEvent, Discriminator>]: (
    event: Extract<ServerEvent, Record<Discriminator, Type>>,
  ) => void;
};

/** A stored listener. Declared as a method so any listener's parameters are accepted. */
type StoredListener = { call(...args: unknown[]): void }['call'];

/** How a connection is read: by `on` handlers or by async iteration, never both. */
type ListenerStyle = 'handlers' | 'iteration';

/** Where a connection is in its life. */
type ConnectionPhase = 'connecting' | 'open' | 'reconnecting' | 'closed';

/** Settles one reconnect attempt: `null` once its socket opens, or the code it closed with. */
type ReconnectSettler = (closeCode: number | null) => void;

/** Wakes an iterator waiting for its next message. */
type StreamWaiter = { wake: (() => void) | null };

/**
 * The delay before reconnect attempt `attempt`: the initial delay doubled per attempt, capped at the
 * maximum, then scaled by a jitter between 0.75 and 1 drawn from `random` (0 to 1), rounded to whole
 * milliseconds.
 */
const computeReconnectDelay = (
  attempt: number,
  initialDelay: number,
  maxDelay: number,
  random: number,
): number => Math.round(Math.min(initialDelay * 2 ** (attempt - 1), maxDelay) * (0.75 + random * 0.25));

/**
 * A WebSocket connection to one endpoint of the API. It sends client events as JSON, reads server
 * events by `on` handlers or by async iteration, queues sends while it is not open, and reconnects
 * when the socket closes with a reconnect code and a `reconnect` option was given.
 *
 * Subclasses open the socket: one with the `ws` package for Node, one with the global `WebSocket` for
 * browsers.
 */
export abstract class WebSocketConnection<
  ClientEvent,
  ServerEvent extends object,
  Discriminator extends keyof ServerEvent & string,
  Query extends object = Record<string, unknown>,
> {
  private phase: ConnectionPhase = 'connecting';
  private socket: WebSocketLike | null = null;
  private socketGeneration = 0;
  private query: Query | undefined;
  private closeRequest: WebSocketCloseOptions | null = null;
  private settleReconnect: ReconnectSettler | null = null;
  private finalClose: WebSocketStreamMessage<ClientEvent, ServerEvent, Query> | null = null;
  private listenerStyle: ListenerStyle | null = null;
  private readonly listeners = new Map<string, Set<StoredListener>>();
  private readonly streamSinks = new Set<
    (message: WebSocketStreamMessage<ClientEvent, ServerEvent, Query>) => void
  >();
  private readonly reconnectOptions: WebSocketReconnectOptions<Query> | null;
  private readonly sendQueue: SendQueue<ClientEvent>;
  private readonly security: SecurityRequirement | readonly SecurityRequirement[] | undefined;

  /**
   * Starts connecting at once. Sends made before the socket opens are queued.
   *
   * @param client - the client whose URL, query and headers the handshake uses.
   * @param path - the endpoint's path.
   * @param discriminator - the server event property that names an event's type.
   * @param options - the query, reconnection and send queue options.
   */
  constructor(
    protected readonly client: BaseStainlexClient,
    private readonly path: string,
    private readonly discriminator: Discriminator,
    options: WebSocketConnectionOptions<Query> = {},
  ) {
    this.query = options.query;
    this.security = options.__security;
    this.reconnectOptions = options.reconnect ?? null;
    this.sendQueue = new SendQueue<ClientEvent>(options.maxQueueSize);
    this.openNextSocket().catch((err: unknown) => {
      this.reportError('could not open the socket', err);
      this.closePermanently(NO_SOCKET_CLOSE_CODE, 'could not open the socket');
    });
  }

  /**
   * Opens one socket and reports its events to `listeners`.
   *
   * @param url - the `ws:` or `wss:` URL, with the query.
   * @param headers - the client's request headers (its credentials and `Accept`), for a socket that can
   *   send them.
   * @param listeners - what the socket reports to.
   */
  protected abstract openSocket(
    url: URL,
    headers: Record<string, string>,
    listeners: WebSocketSocketListeners,
  ): WebSocketLike;

  /** Waits `ms` milliseconds before a reconnect attempt. Overridable, so tests control time. */
  protected sleep(ms: number): Promise<void> {
    return sleep(ms);
  }

  /** Draws the reconnect jitter, from 0 up to 1. Overridable, so tests control randomness. */
  protected random(): number {
    return Math.random();
  }

  /**
   * Sends one client event as JSON. While the connection is connecting or reconnecting the event is
   * queued, and sent in order once a socket opens. A full queue, a closed connection or a failed
   * send is reported as an `error` event.
   */
  send(event: ClientEvent): void {
    if (this.phase === 'connecting' || this.phase === 'reconnecting') {
      if (!this.sendQueue.enqueue(event)) {
        this.reportError('send queue is full, message discarded');
      }
      return;
    }
    if (this.socket?.readyState !== WebSocketReadyState.OPEN) {
      this.reportError('cannot send on a closed WebSocket');
      return;
    }
    try {
      this.socket.send(JSON.stringify(event));
    } catch (err) {
      this.reportError('could not send data', err);
    }
  }

  /**
   * Closes the connection for good. It never reconnects after this, whatever the close code.
   *
   * @param options - the close code and reason; 1000 and `'OK'` by default.
   */
  close(options?: WebSocketCloseOptions): void {
    if (this.phase === 'closed') {
      return;
    }
    const code = options?.code ?? DEFAULT_CLOSE_CODE;
    const reason = options?.reason ?? DEFAULT_CLOSE_REASON;
    this.closeRequest = { code, reason };
    try {
      this.socket?.close(code, reason);
    } catch (err) {
      this.reportError('could not close the connection', err);
    }
    // An open socket reports its own close. Between sockets, or before the first, nothing would.
    if (this.phase !== 'open') {
      this.closePermanently(code, reason);
    }
  }

  /**
   * Adds a listener for a server event type, every server event (`event`), or a lifecycle event.
   * Throws when the connection is already being iterated.
   */
  on<Name extends keyof WebSocketListeners<ClientEvent, ServerEvent, Discriminator, Query> & string>(
    name: Name,
    listener: WebSocketListeners<ClientEvent, ServerEvent, Discriminator, Query>[Name],
  ): this {
    this.claimListenerStyle('handlers');
    const named = this.listeners.get(name) ?? new Set<StoredListener>();
    named.add(listener);
    this.listeners.set(name, named);
    return this;
  }

  /**
   * Iterates the connection's server events and what happens to it, until it closes. Ending the
   * iteration does not close the connection. Throws when `on` handlers were added.
   */
  stream(): AsyncIterableIterator<WebSocketStreamMessage<ClientEvent, ServerEvent, Query>> {
    return this[Symbol.asyncIterator]();
  }

  [Symbol.asyncIterator](): AsyncIterableIterator<WebSocketStreamMessage<ClientEvent, ServerEvent, Query>> {
    this.claimListenerStyle('iteration');
    const buffered: Array<WebSocketStreamMessage<ClientEvent, ServerEvent, Query>> = [];
    const waiter: StreamWaiter = { wake: null };
    const sink = (message: WebSocketStreamMessage<ClientEvent, ServerEvent, Query>): void => {
      buffered.push(message);
      waiter.wake?.();
    };
    if (this.finalClose === null) {
      this.streamSinks.add(sink);
    } else {
      buffered.push(this.finalClose);
    }
    return this.iterateBuffered(buffered, waiter, sink);
  }

  private async *iterateBuffered(
    buffered: Array<WebSocketStreamMessage<ClientEvent, ServerEvent, Query>>,
    waiter: StreamWaiter,
    sink: (message: WebSocketStreamMessage<ClientEvent, ServerEvent, Query>) => void,
  ): AsyncGenerator<WebSocketStreamMessage<ClientEvent, ServerEvent, Query>> {
    try {
      for (;;) {
        const message = buffered.shift();
        if (message === undefined) {
          await new Promise<void>((resolve) => {
            waiter.wake = resolve;
          });
          waiter.wake = null;
          continue;
        }
        yield message;
        if (message.type === 'close') {
          return;
        }
      }
    } finally {
      this.streamSinks.delete(sink);
    }
  }

  private claimListenerStyle(style: ListenerStyle): void {
    if (this.listenerStyle !== null && this.listenerStyle !== style) {
      throw new StainlexError('Read a WebSocket connection with `on` handlers or by iterating it, not both.');
    }
    this.listenerStyle = style;
  }

  /**
   * Builds the handshake from the client's request for the path, so it carries the client's base URL,
   * query and headers, and opens a socket on it. The credentials are the ones `__security` picks, as
   * for an HTTP request; a handshake with none of its alternatives' credentials set is refused before
   * any socket opens.
   */
  private async openNextSocket(): Promise<void> {
    const { url, req } = await this.client.buildRequest({
      method: 'get',
      path: this.path,
      query: this.query,
      ...(this.security === undefined ? {} : { __security: this.security }),
    });
    if (this.phase === 'closed') {
      return;
    }
    const socketURL = new URL(url);
    socketURL.protocol = socketURL.protocol === 'http:' ? 'ws:' : 'wss:';
    const headers: Record<string, string> = {};
    req.headers.forEach((value, name) => {
      headers[name] = value;
    });
    this.socketGeneration += 1;
    this.socket = this.openSocket(socketURL, headers, this.listenToSocket(this.socketGeneration));
  }

  /** The listeners for one socket. They ignore it once a later socket has replaced it. */
  private listenToSocket(generation: number): WebSocketSocketListeners {
    const isCurrent = (): boolean => generation === this.socketGeneration && this.phase !== 'closed';
    return {
      onOpen: () => isCurrent() && this.handleOpen(),
      onMessage: (data) => isCurrent() && this.handleMessage(data),
      onError: (error) => isCurrent() && this.handleSocketError(error),
      onClose: (code, reason) => isCurrent() && this.handleClose(code, reason),
    };
  }

  private handleOpen(): void {
    this.phase = 'open';
    this.flushSendQueue();
    const settle = this.settleReconnect;
    if (settle !== null) {
      this.settleReconnect = null;
      settle(null);
      this.publish({ type: 'reconnected' });
    }
  }

  private handleMessage(data: WebSocketMessageData): void {
    if (typeof data !== 'string') {
      this.reportError('received a binary message, which this connection does not read');
      return;
    }
    let event: ServerEvent;
    try {
      event = JSON.parse(data) as ServerEvent;
    } catch (err) {
      this.reportError('could not parse a message as JSON', err);
      return;
    }
    this.publish({ type: 'message', message: event });
  }

  /** Reports a socket error, except while reconnecting, whose failures end in a close of their own. */
  private handleSocketError(error: Error): void {
    if (this.phase !== 'reconnecting') {
      this.reportError(error.message, error);
    }
  }

  private handleClose(code: number, reason: string): void {
    this.socket = null;
    const settle = this.settleReconnect;
    if (settle !== null) {
      this.settleReconnect = null;
      settle(code);
      return;
    }
    if (this.closeRequest === null && this.canReconnect(code)) {
      void this.reconnect(code);
      return;
    }
    this.closePermanently(code, reason);
  }

  private canReconnect(code: number): boolean {
    return (
      this.reconnectOptions !== null &&
      (this.reconnectOptions.maxRetries ?? DEFAULT_MAX_RETRIES) !== 0 &&
      isReconnectCloseCode(code)
    );
  }

  /**
   * Reconnects after a close with `firstCode`: before each attempt it asks the handler, which may
   * abort or replace the query, then waits the backoff delay. It closes for good with the last close
   * code once every attempt has failed.
   */
  private async reconnect(firstCode: number): Promise<void> {
    const options = this.reconnectOptions;
    if (options === null) {
      return;
    }
    this.phase = 'reconnecting';
    const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    let closeCode = firstCode;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const delay = computeReconnectDelay(
        attempt,
        options.initialDelay ?? DEFAULT_INITIAL_DELAY_MS,
        options.maxDelay ?? DEFAULT_MAX_DELAY_MS,
        this.random(),
      );
      if (
        !this.askToReconnect(options, {
          attempt,
          maxAttempts: maxRetries,
          delay,
          closeCode,
          parameters: this.copyQuery(),
        })
      ) {
        return;
      }
      await this.sleep(delay);
      if (this.isClosed()) {
        return;
      }
      const failedWith = await this.attemptReconnect();
      if (failedWith === null || this.isClosed()) {
        return;
      }
      closeCode = failedWith;
      if (!isReconnectCloseCode(closeCode)) {
        this.reportError(`reconnect stopped: close code ${closeCode} does not allow a reconnect`);
        this.closePermanently(closeCode, 'reconnect stopped');
        return;
      }
    }
    this.reportError(`reconnect failed after ${maxRetries} attempts (close code ${closeCode})`);
    this.closePermanently(closeCode, `reconnect failed after ${maxRetries} attempts`);
  }

  /**
   * Calls the `onReconnecting` handler, applies a query it returns and announces the attempt.
   *
   * @returns whether to go on; `false` once the handler aborted, threw or closed the connection.
   */
  private askToReconnect(
    options: WebSocketReconnectOptions<Query>,
    event: ReconnectingEvent<Query>,
  ): boolean {
    let overrides: ReconnectingOverrides<Query> | void;
    try {
      overrides = options.onReconnecting(event);
    } catch (err) {
      this.reportError('onReconnecting threw', err);
      this.closePermanently(event.closeCode, 'onReconnecting threw');
      return false;
    }
    if (overrides !== undefined && 'abort' in overrides) {
      this.closePermanently(event.closeCode, 'reconnect aborted by handler');
      return false;
    }
    // The handler may have closed the connection itself.
    if (this.isClosed()) {
      return false;
    }
    if (overrides !== undefined && 'parameters' in overrides) {
      this.query = overrides.parameters;
    }
    try {
      this.publish({ type: 'reconnecting', reconnect: { ...event, parameters: this.copyQuery() } });
    } catch (err) {
      this.reportError('a reconnecting listener threw', err);
    }
    return !this.isClosed();
  }

  /** Opens the next socket and waits for it. Resolves `null` once it opens, or the code it closed with. */
  private async attemptReconnect(): Promise<number | null> {
    const outcome = new Promise<number | null>((resolve) => {
      this.settleReconnect = resolve;
    });
    try {
      await this.openNextSocket();
    } catch {
      this.settleReconnect = null;
      return NO_SOCKET_CLOSE_CODE;
    }
    return outcome;
  }

  /** Whether the connection has closed for good. A method, so a check after an `await` reads it afresh. */
  private isClosed(): boolean {
    return this.phase === 'closed';
  }

  private copyQuery(): Query | undefined {
    return this.query === undefined ? undefined : { ...this.query };
  }

  private flushSendQueue(): void {
    const socket = this.socket;
    if (socket === null) {
      return;
    }
    try {
      this.sendQueue.flush((data) => socket.send(data));
    } catch (err) {
      this.reportError('could not send queued data', err);
    }
  }

  /** Ends the connection: reports `close` with the messages never sent, once. */
  private closePermanently(code: number, reason: string): void {
    if (this.phase === 'closed') {
      return;
    }
    this.phase = 'closed';
    this.socket = null;
    this.settleReconnect?.(null);
    this.settleReconnect = null;
    const message: WebSocketStreamMessage<ClientEvent, ServerEvent, Query> = {
      type: 'close',
      code,
      reason,
      unsent: this.sendQueue.drain(),
    };
    this.finalClose = message;
    this.publish(message);
    this.streamSinks.clear();
  }

  /**
   * Reports an error as an `error` event. With nobody listening it becomes an unhandled rejection,
   * so it is not lost.
   */
  private reportError(message: string, cause?: unknown): void {
    const error = new WebSocketError(message);
    if (cause !== undefined) {
      Object.assign(error, { cause });
    }
    if (!this.listeners.has('error') && this.streamSinks.size === 0) {
      const unheard = new WebSocketError(
        `${message}\n\nAdd an \`error\` listener, \`connection.on('error', (error) => ...)\`, to handle it.`,
      );
      Object.assign(unheard, { cause });
      void Promise.reject(unheard);
      return;
    }
    this.publish({ type: 'error', error });
  }

  /** Hands a message to every iterator and to its listeners. */
  private publish(message: WebSocketStreamMessage<ClientEvent, ServerEvent, Query>): void {
    this.streamSinks.forEach((sink) => sink(message));
    switch (message.type) {
      case 'message':
        this.emit('event', message.message);
        this.emitByType(message.message);
        return;
      case 'error':
        this.emit('error', message.error);
        return;
      case 'reconnecting':
        this.emit('reconnecting', message.reconnect);
        return;
      case 'reconnected':
        this.emit('reconnected');
        return;
      case 'close':
        this.emit('close', message.code, message.reason, message.unsent);
    }
  }

  private emitByType(event: ServerEvent): void {
    const type: unknown = event[this.discriminator];
    if (typeof type === 'string' && !lifecycleListenerNames.has(type)) {
      this.emit(type, event);
    }
  }

  private emit(name: string, ...args: unknown[]): void {
    this.listeners.get(name)?.forEach((listener) => listener(...args));
  }
}
