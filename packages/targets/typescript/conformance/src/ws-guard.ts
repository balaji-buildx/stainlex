import { createRequire } from 'node:module';
import { join } from 'node:path';

import { recordOrigin } from './fetch-guard';
import type { IFetchGuardOrigins } from './interfaces/i-fetch-guard-origins';
import type { WebSocketClass } from './interfaces/i-web-socket-class';

/** The own members of a class that a subclass has of its own, so they are never copied onto it. */
const ownClassMembers: ReadonlySet<string> = new Set(['prototype', 'length', 'name']);

/**
 * Narrows `require('ws')` to the class it exports.
 *
 * @param value - the module's exports.
 * @returns whether it is a function, as `ws`'s `WebSocket` class is.
 */
function isWebSocketClass(value: unknown): value is WebSocketClass {
  return typeof value === 'function';
}

/**
 * Sends a fixture address to the scripted server, or refuses it.
 *
 * @param address - the address the SDK opens; `null` is `ws`'s own server-side construction, passed on.
 * @param origins - where every origin, and every refused one, is recorded once.
 * @param serverOrigin - the scripted server's origin, `http://127.0.0.1:<port>`.
 * @param fixtureHostSuffix - the host suffix of a fixture origin.
 * @returns the address on the server: `ws:` for an `http:` server, the path and query kept.
 */
function guardAddress(
  address: string | URL | null,
  origins: IFetchGuardOrigins,
  serverOrigin: string,
  fixtureHostSuffix: string,
): string | null {
  if (address === null) {
    return null;
  }
  const url = new URL(address);
  recordOrigin(origins.requestedOrigins, url.origin);
  if (!url.hostname.endsWith(fixtureHostSuffix)) {
    recordOrigin(origins.refusedOrigins, url.origin);
    throw new TypeError(`conformance: refused origin ${url.origin}`);
  }
  // Assigned rather than resolved against the server, as the fetch guard does, so a path cannot name
  // another host.
  const rewritten = new URL(serverOrigin);
  rewritten.protocol = rewritten.protocol === 'https:' ? 'wss:' : 'ws:';
  rewritten.pathname = url.pathname;
  rewritten.search = url.search;
  return rewritten.href;
}

/**
 * Builds the subclass of `ws`'s `WebSocket` that guards every address, carrying `ws`'s other exports.
 *
 * @remarks
 * A generated SDK reads `WS.WebSocket` through `import * as WS from 'ws'`, which TypeScript compiles to
 * `__importStar(require('ws'))`; that copies only the module's own members. So every own member of the
 * original class (`WebSocketServer`, `createWebSocketStream`, `OPEN`, …) is copied onto the subclass,
 * and its `WebSocket` names the subclass itself.
 *
 * @param unguarded - `ws`'s `WebSocket` class.
 * @param origins - where every origin, and every refused one, is recorded once.
 * @param serverOrigin - the scripted server's origin.
 * @param fixtureHostSuffix - the host suffix of a fixture origin.
 * @returns the guarded class.
 */
function createGuardedWebSocket(
  unguarded: WebSocketClass,
  origins: IFetchGuardOrigins,
  serverOrigin: string,
  fixtureHostSuffix: string,
): WebSocketClass {
  class GuardedWebSocket extends unguarded {
    constructor(address: string | URL | null, ...settings: unknown[]) {
      super(guardAddress(address, origins, serverOrigin, fixtureHostSuffix), ...settings);
    }
  }
  for (const name of Object.getOwnPropertyNames(unguarded)) {
    const descriptor = Object.getOwnPropertyDescriptor(unguarded, name);
    if (!ownClassMembers.has(name) && descriptor !== undefined) {
      Object.defineProperty(GuardedWebSocket, name, descriptor);
    }
  }
  Object.defineProperty(GuardedWebSocket, 'WebSocket', {
    value: GuardedWebSocket,
    enumerable: true,
    writable: true,
    configurable: true,
  });
  return GuardedWebSocket;
}

/**
 * Replaces every WebSocket class the SDK can reach with a guarded one (D70 layer 3 for WebSockets,
 * MB-9), before the SDK is imported: the runtime's global `WebSocket`, which the runtime's browser
 * socket opens, and the `ws` module, which its Node socket opens.
 *
 * @remarks
 * - The global `WebSocket` (undici's, on Node 22 and later) is replaced whenever it is defined, by the
 *   same address rule, whether or not `ws` resolves.
 * - `ws` is resolved from `sdkDirectory`, as the SDK's own `require('ws')` resolves it, and its
 *   module-cache entry's exports are replaced, so the SDK receives the guarded class. `fetch` is not on
 *   the `ws` path, so the fetch guard alone would let a WebSocket reach the network.
 * - A host ending in `fixtureHostSuffix` is sent to the scripted server: `ws:` for its `http:` origin,
 *   the path and query kept. Any other origin is recorded as refused, and the constructor throws
 *   `TypeError('conformance: refused origin <origin>')` before any connection is made.
 * - When `ws` does not resolve from `sdkDirectory`, its guard is not installed: an SDK without
 *   WebSocket methods has no `ws` to guard.
 * - Only `ws`'s `require` entry is guarded. Its `import` condition loads `wrapper.mjs`, which reaches
 *   `lib/websocket.js` directly; the generated SDK is CommonJS and is loaded through `require`, so that
 *   path is never taken.
 *
 * @param origins - the fetch guard's origins, which the WebSocket origins join.
 * @param serverOrigin - the scripted server's origin, `http://127.0.0.1:<port>`.
 * @param fixtureHostSuffix - the host suffix of a fixture origin.
 * @param sdkDirectory - `<root>/build/sdk`, where the SDK's `require('ws')` starts resolving.
 */
export function installWebSocketGuard(
  origins: IFetchGuardOrigins,
  serverOrigin: string,
  fixtureHostSuffix: string,
  sdkDirectory: string,
): void {
  const globalWebSocket: unknown = Reflect.get(globalThis, 'WebSocket');
  if (isWebSocketClass(globalWebSocket)) {
    const guarded = createGuardedWebSocket(
      globalWebSocket,
      origins,
      serverOrigin,
      fixtureHostSuffix,
    );
    Reflect.set(globalThis, 'WebSocket', guarded);
  }
  const sdkRequire = createRequire(join(sdkDirectory, 'package.json'));
  let wsPath: string;
  try {
    wsPath = sdkRequire.resolve('ws');
  } catch {
    return;
  }
  const unguarded: unknown = sdkRequire(wsPath);
  const cached = sdkRequire.cache[wsPath];
  if (!isWebSocketClass(unguarded) || cached === undefined) {
    return;
  }
  cached.exports = createGuardedWebSocket(unguarded, origins, serverOrigin, fixtureHostSuffix);
}
