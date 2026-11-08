import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

import type { IFetchGuardOrigins } from './interfaces/i-fetch-guard-origins';
import type { WebSocketClass } from './interfaces/i-web-socket-class';
import { installWebSocketGuard } from './ws-guard';

const fixtureHostSuffix = '.conformance.invalid';
/** This spec's folder: `ws` resolves from it to the repository's own copy. */
const specDirectory = dirname(fileURLToPath(import.meta.url));
/** A `require` that resolves as the guard does from {@link specDirectory}. */
const localRequire = createRequire(join(specDirectory, 'package.json'));
/** The file `require('ws')` loads, whose module-cache entry the guard replaces. */
const wsPath = localRequire.resolve('ws');
/** `ws`'s own exports, put back after each case so no case leaks its guard. */
let unguardedExports: unknown;
/** The runtime's global `WebSocket`, put back after each case for the same reason. */
let unguardedGlobalWebSocket: unknown;

/**
 * Narrows a value to a constructor of WebSocket instances.
 *
 * @param value - the value.
 * @returns whether it is a function.
 */
function isWebSocketClass(value: unknown): value is WebSocketClass {
  return typeof value === 'function';
}

/**
 * Reads the `WebSocket` member of `require('ws')`, as `import * as WS from 'ws'` does.
 *
 * @returns the class.
 */
function requireWebSocketMember(): WebSocketClass {
  const wsModule: unknown = localRequire('ws');
  const member: unknown =
    typeof wsModule === 'function' ? Reflect.get(wsModule, 'WebSocket') : undefined;
  if (!isWebSocketClass(member)) {
    throw new TypeError('ws exports no WebSocket class');
  }
  return member;
}

beforeEach(() => {
  localRequire('ws');
  unguardedExports = localRequire.cache[wsPath]?.exports;
  unguardedGlobalWebSocket = Reflect.get(globalThis, 'WebSocket');
});

afterEach(() => {
  const cached = localRequire.cache[wsPath];
  if (cached !== undefined) {
    cached.exports = unguardedExports;
  }
  Reflect.set(globalThis, 'WebSocket', unguardedGlobalWebSocket);
});

describe('installWebSocketGuard', () => {
  it('the ws guard rewrites wss://rt.conformance.invalid/x to the server and refuses ws://example.com', async () => {
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await new Promise((resolve) => server.once('listening', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    const origins: IFetchGuardOrigins = { requestedOrigins: [], refusedOrigins: [] };

    try {
      installWebSocketGuard(origins, `http://127.0.0.1:${port}`, fixtureHostSuffix, specDirectory);
      const GuardedWebSocket = requireWebSocketMember();
      const upgraded = new Promise<string | undefined>((resolve) => {
        server.once('connection', (_socket, request: IncomingMessage) => {
          resolve(request.url);
        });
      });

      new GuardedWebSocket('wss://rt.conformance.invalid/x?y=1');

      expect(await upgraded).toBe('/x?y=1');
      expect(() => new GuardedWebSocket('ws://example.com')).toThrow(
        'conformance: refused origin ws://example.com',
      );
      expect(origins).toEqual({
        requestedOrigins: ['wss://rt.conformance.invalid', 'ws://example.com'],
        refusedOrigins: ['ws://example.com'],
      });
    } finally {
      server.clients.forEach((socket) => {
        socket.terminate();
      });
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('the global WebSocket is guarded by the same rule: rewritten to the server, other origins refused', async () => {
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await new Promise((resolve) => server.once('listening', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    const origins: IFetchGuardOrigins = { requestedOrigins: [], refusedOrigins: [] };

    try {
      installWebSocketGuard(origins, `http://127.0.0.1:${port}`, fixtureHostSuffix, specDirectory);
      const GlobalWebSocket: unknown = Reflect.get(globalThis, 'WebSocket');
      expect(GlobalWebSocket).not.toBe(unguardedGlobalWebSocket);
      if (!isWebSocketClass(GlobalWebSocket)) {
        throw new TypeError('the runtime has no global WebSocket');
      }
      const upgraded = new Promise<string | undefined>((resolve) => {
        server.once('connection', (_socket, request: IncomingMessage) => {
          resolve(request.url);
        });
      });

      new GlobalWebSocket('wss://rt.conformance.invalid/g?z=2');

      expect(await upgraded).toBe('/g?z=2');
      expect(() => new GlobalWebSocket('wss://example.com/x')).toThrow(
        'conformance: refused origin wss://example.com',
      );
      expect(origins.refusedOrigins).toEqual(['wss://example.com']);
    } finally {
      server.clients.forEach((socket) => {
        socket.terminate();
      });
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('the guarded export keeps ws statics as own members, with WebSocket naming itself (extra)', () => {
    const origins: IFetchGuardOrigins = { requestedOrigins: [], refusedOrigins: [] };

    installWebSocketGuard(origins, 'http://127.0.0.1:4555', fixtureHostSuffix, specDirectory);
    const guarded: unknown = localRequire('ws');

    expect(guarded).not.toBe(unguardedExports);
    expect(typeof guarded).toBe('function');
    if (typeof guarded === 'function') {
      expect(Object.getOwnPropertyNames(guarded)).toEqual(
        expect.arrayContaining(['WebSocket', 'WebSocketServer', 'createWebSocketStream', 'OPEN']),
      );
      expect(Reflect.get(guarded, 'WebSocket')).toBe(guarded);
      expect(Reflect.get(guarded, 'OPEN')).toBe(1);
    }
  });

  it('a folder where ws does not resolve installs nothing and does not throw (extra)', () => {
    // pnpm's NODE_PATH reaches the hoisted ws from any folder, so the folder holds a `ws` whose main
    // file is missing: its own node_modules is searched first, and the resolve fails.
    const emptyDirectory = mkdtempSync(join(tmpdir(), 'stainlex-no-ws-'));
    mkdirSync(join(emptyDirectory, 'node_modules', 'ws'), { recursive: true });
    writeFileSync(
      join(emptyDirectory, 'node_modules', 'ws', 'package.json'),
      JSON.stringify({ name: 'ws', main: 'missing.js' }),
    );
    const origins: IFetchGuardOrigins = { requestedOrigins: [], refusedOrigins: [] };

    try {
      installWebSocketGuard(origins, 'http://127.0.0.1:4555', fixtureHostSuffix, emptyDirectory);

      expect(localRequire('ws')).toBe(unguardedExports);
    } finally {
      rmSync(emptyDirectory, { recursive: true, force: true });
    }
  });
});
