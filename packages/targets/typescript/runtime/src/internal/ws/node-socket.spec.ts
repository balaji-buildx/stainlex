import { describe, expect, it, vi } from 'vitest';

import { openNodeSocket, type NodeWebSocketOptions } from './node-socket';
import type { WebSocketSocketListeners } from './socket';

type FakeListener = (...args: never[]) => void;

/** A stand-in for the `ws` package's `WebSocket`: it records how it was built and its listeners. */
class FakeNodeWebSocket {
  static built: FakeNodeWebSocket[] = [];
  readonly readyState = 0;
  readonly listeners = new Map<string, FakeListener>();
  readonly send = vi.fn();
  readonly close = vi.fn();

  constructor(
    readonly url: string | URL,
    readonly options: NodeWebSocketOptions | undefined,
  ) {
    FakeNodeWebSocket.built.push(this);
  }

  on(event: string, listener: FakeListener): this {
    this.listeners.set(event, listener);
    return this;
  }

  /** Calls the listener registered for `event` with `args`, as `ws` would. */
  fire(event: string, ...args: unknown[]): void {
    const listener = this.listeners.get(event) as ((...values: unknown[]) => void) | undefined;
    listener?.(...args);
  }
}

/** Listeners that record every call. */
function recordListeners(): WebSocketSocketListeners {
  return { onOpen: vi.fn(), onMessage: vi.fn(), onError: vi.fn(), onClose: vi.fn() };
}

describe('openNodeSocket', () => {
  it('opens the URL with the headers given and returns the socket itself', () => {
    const url = new URL('wss://api.example.invalid/realtime?model=m');
    const socket = openNodeSocket(FakeNodeWebSocket, url, { Authorization: 'Bearer k' }, recordListeners());
    const built = FakeNodeWebSocket.built[FakeNodeWebSocket.built.length - 1];

    expect(built?.url).toBe(url);
    expect(built?.options).toEqual({ headers: { Authorization: 'Bearer k' } });
    expect(socket).toBe(built);
  });

  it('hands on a text frame as a string and a binary frame as its bytes', () => {
    const listeners = recordListeners();
    openNodeSocket(FakeNodeWebSocket, new URL('ws://localhost/'), {}, listeners);
    const built = FakeNodeWebSocket.built[FakeNodeWebSocket.built.length - 1];

    built?.fire('message', Buffer.from('{"type":"hello"}'), false);
    built?.fire('message', [Buffer.from('{"type":'), Buffer.from('"split"}')], false);
    built?.fire('message', Buffer.from([1, 2]), true);

    expect(listeners.onMessage).toHaveBeenNthCalledWith(1, '{"type":"hello"}');
    expect(listeners.onMessage).toHaveBeenNthCalledWith(2, '{"type":"split"}');
    expect(listeners.onMessage).toHaveBeenNthCalledWith(3, new Uint8Array([1, 2]));
  });

  it('reports open, error and close, with the close reason as text', () => {
    const listeners = recordListeners();
    openNodeSocket(FakeNodeWebSocket, new URL('ws://localhost/'), {}, listeners);
    const built = FakeNodeWebSocket.built[FakeNodeWebSocket.built.length - 1];
    const failure = new Error('reset');

    built?.fire('open');
    built?.fire('error', failure);
    built?.fire('close', 1006, Buffer.from('gone'));

    expect(listeners.onOpen).toHaveBeenCalledOnce();
    expect(listeners.onError).toHaveBeenCalledWith(failure);
    expect(listeners.onClose).toHaveBeenCalledWith(1006, 'gone');
  });

  it('hands on a close reason given as a string, as Bun 1.2 `ws` gives it', () => {
    const listeners = recordListeners();
    openNodeSocket(FakeNodeWebSocket, new URL('ws://localhost/'), {}, listeners);
    const built = FakeNodeWebSocket.built[FakeNodeWebSocket.built.length - 1];

    built?.fire('close', 1000, 'bye');

    expect(listeners.onClose).toHaveBeenCalledWith(1000, 'bye');
  });
});
