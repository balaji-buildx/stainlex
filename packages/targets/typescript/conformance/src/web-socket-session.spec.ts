import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runCalls } from './call-runner';
import { ConformanceCallShape } from './conformance-call-shape';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { JsonValue } from './interfaces/i-json-value';
import type { IRunEnvironment } from './interfaces/i-run-environment';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { SdkClientOptions } from './interfaces/i-sdk-module';
import type {
  ISdkReconnectOptions,
  ISdkWebSocketCloseOptions,
  ISdkWebSocketConnection,
  ISdkWebSocketMessage,
  SdkWebSocketOptions,
} from './interfaces/i-sdk-web-socket';
import type { IWebSocketStep } from './interfaces/i-web-socket-step';

/** Every module path the fake importer was asked for, in order. */
let importedPaths: string[];
/** Every fake connection built, in order. */
let builtConnections: FakeRealtimeWS[];
/** The items each new fake connection publishes as soon as it is built, before any step runs. */
let itemsOnOpen: ISdkWebSocketMessage[];
/** The items each new fake connection publishes 20 ms after it is built, on a timer. */
let itemsLater: ISdkWebSocketMessage[];

/** The fake SDK's client class. */
class Acme {
  constructor(readonly options: SdkClientOptions) {}
}

/**
 * A fake generated `<Resource>WS`: like the runtime, it hands an item only to an iterator that exists
 * when the item is published, and it answers `{type: ping}` with `{type: pong}`.
 */
class FakeRealtimeWS implements ISdkWebSocketConnection {
  readonly sent: JsonValue[] = [];
  /** For each send, the types of the items published before it. */
  readonly publishedBeforeSends: string[][] = [];
  closedWith: ISdkWebSocketCloseOptions | null = null;
  private readonly buffered: ISdkWebSocketMessage[] = [];
  private readonly publishedTypes: string[] = [];
  private isIterated = false;
  private wake: (() => void) | null = null;

  constructor(
    readonly client: object,
    readonly options: SdkWebSocketOptions,
  ) {
    builtConnections.push(this);
    const opening = [...itemsOnOpen];
    // Published a microtask later, as the runtime's socket events are.
    queueMicrotask(() => {
      opening.forEach((item) => {
        this.publish(item);
      });
    });
    const later = [...itemsLater];
    if (later.length > 0) {
      setTimeout(() => {
        later.forEach((item) => {
          this.publish(item);
        });
      }, 20);
    }
  }

  send(event: JsonValue): void {
    this.sent.push(event);
    this.publishedBeforeSends.push([...this.publishedTypes]);
    if (typeof event === 'object' && event !== null && Reflect.get(event, 'type') === 'ping') {
      this.publish({ type: 'message', message: { type: 'pong' } });
    }
  }

  close(options: ISdkWebSocketCloseOptions): void {
    this.closedWith = options;
    this.publish({ type: 'close', code: options.code });
  }

  [Symbol.asyncIterator](): AsyncIterator<ISdkWebSocketMessage> {
    this.isIterated = true;
    return this.iterate();
  }

  private publish(item: ISdkWebSocketMessage): void {
    this.publishedTypes.push(item.type);
    if (this.isIterated) {
      this.buffered.push(item);
      this.wake?.();
    }
  }

  private async *iterate(): AsyncGenerator<ISdkWebSocketMessage> {
    for (;;) {
      const item = this.buffered.shift();
      if (item === undefined) {
        await new Promise<void>((resolve) => {
          this.wake = resolve;
        });
        continue;
      }
      yield item;
      if (item.type === 'close') {
        return;
      }
    }
  }
}

/**
 * Narrows a built option to the runtime's reconnect options.
 *
 * @param value - the option.
 * @returns whether it has an `onReconnecting` function.
 */
function isReconnectOptions(value: unknown): value is ISdkReconnectOptions {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'onReconnecting') === 'function'
  );
}

/**
 * A session that closes at once. The fault cases use it, so a refusal that regresses runs a session
 * that ends with an unexpected outcome at once, rather than one that waits for a close until the
 * test timeout.
 */
const closingSession: IWebSocketStep[] = [{ close: 1000 }];

/** The name-map entry of the WebSocket target, with the entry task 66 writes. */
const realtimeConnect = {
  neutral: 'realtime.connect',
  memberPath: ['realtime', 'connect'],
  positionalArguments: [],
  hasParamsArgument: false,
  callShape: ConformanceCallShape.webSocket,
  hasRequestOptionsArgument: false,
  webSocketEntry: { modulePath: 'resources/realtime/ws', className: 'RealtimeWS' },
  browserWebSocketEntry: {
    modulePath: 'resources/realtime/websocket',
    className: 'RealtimeWebSocket',
  },
};

/** A WebSocket target whose SDK writes no browser class, as for a header-auth API (task 78). */
const realtimeNodeOnly = {
  ...realtimeConnect,
  neutral: 'realtime.nodeOnly',
  memberPath: ['realtime', 'nodeOnly'],
  browserWebSocketEntry: null,
};

/** A target whose entry names no WebSocket class: an HTTP method. */
const realtimeWithoutEntry = {
  neutral: 'realtime.plain',
  memberPath: ['realtime', 'plain'],
  positionalArguments: [],
  hasParamsArgument: false,
  callShape: ConformanceCallShape.request,
  hasRequestOptionsArgument: true,
  webSocketEntry: null,
  browserWebSocketEntry: null,
};

const nameMap: IConformanceNameMap = {
  clientOptions: [{ neutral: 'api_key', target: 'apiKey' }],
  requestOptions: [
    { neutral: 'query', target: 'query' },
    { neutral: 'reconnect', target: 'reconnect' },
    { neutral: 'timeout', target: 'timeout' },
    { neutral: 'headers', target: 'headers' },
  ],
  methods: [realtimeConnect, realtimeWithoutEntry, realtimeNodeOnly],
};

/**
 * Builds a run environment whose importer answers with the given module.
 *
 * @param module - what every import resolves to; `null` makes it reject.
 * @returns the environment.
 */
function environmentWith(module: object | null = { RealtimeWS: FakeRealtimeWS }): IRunEnvironment {
  return {
    runDirectory: '.',
    now: () => 0,
    importSdkModule: (modulePath): Promise<object> => {
      importedPaths.push(modulePath);
      return module === null
        ? Promise.reject(new Error(`Cannot find module '${modulePath}'`))
        : Promise.resolve(module);
    },
  };
}

/**
 * Builds the driver input of one `webSocketSession` call.
 *
 * @param session - the client's steps.
 * @param overrides - the call's fields that differ.
 * @returns the input.
 */
function sessionInput(
  session: IWebSocketStep[],
  overrides: Partial<IScenarioCall> = {},
): IDriverInput {
  return {
    serverOrigin: 'http://127.0.0.1:4555',
    fixtureHostSuffix: '.conformance.invalid',
    clientOptions: { api_key: 'k' },
    calls: [{ target: 'realtime.connect', mode: 'webSocketSession', session, ...overrides }],
  };
}

beforeEach(() => {
  importedPaths = [];
  builtConnections = [];
  itemsOnOpen = [];
  itemsLater = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe('runCalls, the webSocketSession mode', () => {
  it('a session sends {type: ping} and receives {type: pong}', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ send: { type: 'ping' } }, { receive: 1 }, { waitMs: 5 }, { close: 1000 }]),
      environmentWith(),
    );

    expect(report).toEqual({
      outcomes: [{ result: { received: [{ type: 'pong' }], closeCode: 1000, reconnects: 0 } }],
      faults: [],
      logs: [],
    });
    expect(importedPaths).toEqual(['resources/realtime/ws']);
    const [connection] = builtConnections;
    expect(connection?.client).toBeInstanceOf(Acme);
    expect(connection?.options).toEqual({});
    expect(connection?.sent).toEqual([{ type: 'ping' }]);
    expect(connection?.closedWith).toEqual({ code: 1000, reason: '' });
  });

  it('an item published before the first step is not lost, because iteration starts at once', async () => {
    itemsOnOpen = [
      { type: 'message', message: { type: 'hello' } },
      { type: 'close', code: 1006 },
    ];

    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ waitMs: 5 }, { receive: 1 }]),
      environmentWith(),
    );

    expect(report.outcomes).toEqual([
      { result: { received: [{ type: 'hello' }], closeCode: 1006, reconnects: 0 } },
    ]);
  });

  it('after the last step the session reads on to the close item for its code (extra)', async () => {
    itemsOnOpen = [
      { type: 'message', message: { type: 'hello' } },
      { type: 'error' },
      { type: 'message', message: { type: 'late' } },
      { type: 'close', code: 1006 },
    ];

    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ receive: 1 }]),
      environmentWith(),
    );

    expect(report.outcomes).toEqual([
      {
        result: { received: [{ type: 'hello' }, { type: 'late' }], closeCode: 1006, reconnects: 0 },
      },
    ]);
  });

  it('reconnect continue installs a handler returning nothing, and reconnected items are counted', async () => {
    itemsOnOpen = [
      { type: 'reconnecting' },
      { type: 'reconnected' },
      { type: 'message', message: { type: 'ack' } },
    ];

    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ receive: 1 }, { close: 1000 }], {
        requestOptions: { reconnect: 'continue', query: { a: '1' } },
      }),
      environmentWith(),
    );

    expect(report.outcomes).toEqual([
      { result: { received: [{ type: 'ack' }], closeCode: 1000, reconnects: 1 } },
    ]);
    const options = builtConnections[0]?.options;
    expect(options?.['query']).toEqual({ a: '1' });
    const reconnect = options?.['reconnect'];
    expect(isReconnectOptions(reconnect)).toBe(true);
    if (isReconnectOptions(reconnect)) {
      expect(reconnect.onReconnecting()).toBeUndefined();
    }
  });

  it('waitForReconnecting holds the next step until the reconnecting item arrives (task 78)', async () => {
    itemsOnOpen = [{ type: 'message', message: { type: 'hello' } }];
    itemsLater = [{ type: 'reconnecting' }];

    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput(
        [{ receive: 1 }, { waitForReconnecting: true }, { send: { type: 'm1' } }, { close: 1000 }],
        { requestOptions: { reconnect: 'continue' } },
      ),
      environmentWith(),
    );

    expect(report.outcomes).toEqual([
      { result: { received: [{ type: 'hello' }], closeCode: 1000, reconnects: 0 } },
    ]);
    expect(builtConnections[0]?.sent).toEqual([{ type: 'm1' }]);
    expect(builtConnections[0]?.publishedBeforeSends).toEqual([['message', 'reconnecting']]);
  });

  it('waitForReconnecting counts a reconnecting item read before the step (task 78)', async () => {
    itemsOnOpen = [{ type: 'reconnecting' }, { type: 'message', message: { type: 'hello' } }];

    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ receive: 1 }, { waitForReconnecting: true }, { close: 1000 }], {
        requestOptions: { reconnect: 'continue' },
      }),
      environmentWith(),
    );

    expect(report.outcomes).toEqual([
      { result: { received: [{ type: 'hello' }], closeCode: 1000, reconnects: 0 } },
    ]);
  });

  it('waitForReconnecting gives up after 10000 ms with a fault, and closes the connection (task 78)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    const running = runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ waitForReconnecting: true }, { send: { type: 'never' } }], {
        requestOptions: { reconnect: 'continue' },
      }),
      environmentWith(),
    );
    await vi.advanceTimersByTimeAsync(10_000);
    const report = await running;

    expect(report).toEqual({
      outcomes: [{}],
      faults: ['call 0: no reconnecting item arrived within 10000 ms'],
      logs: [],
    });
    expect(builtConnections[0]?.sent).toEqual([]);
    expect(builtConnections[0]?.closedWith).toEqual({ code: 1000, reason: '' });
  });

  it('browser: true builds the browser class from its own module (task 78)', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ send: { type: 'ping' } }, { receive: 1 }, { close: 1000 }], {
        browser: true,
      }),
      environmentWith({ RealtimeWebSocket: FakeRealtimeWS }),
    );

    expect(report).toEqual({
      outcomes: [{ result: { received: [{ type: 'pong' }], closeCode: 1000, reconnects: 0 } }],
      faults: [],
      logs: [],
    });
    expect(importedPaths).toEqual(['resources/realtime/websocket']);
  });

  it('browser: true on a target whose SDK has no browser class is a fault, never the Node class (task 78)', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput(closingSession, { target: 'realtime.nodeOnly', browser: true }),
      environmentWith(),
    );

    expect(report).toEqual({
      outcomes: [{}],
      faults: ["call 0: target 'realtime.nodeOnly' has no browser WebSocket class in the name map"],
      logs: [],
    });
    expect(builtConnections).toEqual([]);
  });

  it('a close during a receive ends the session with the items read so far (extra)', async () => {
    itemsOnOpen = [{ type: 'close', code: 1011 }];

    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ receive: 2 }, { send: { type: 'never' } }]),
      environmentWith(),
    );

    expect(report.outcomes).toEqual([{ result: { received: [], closeCode: 1011, reconnects: 0 } }]);
    expect(builtConnections[0]?.sent).toEqual([]);
  });

  it.each<[string, IDriverInput, IRunEnvironment, string]>([
    [
      'a target with no WebSocket entry',
      sessionInput(closingSession, { target: 'realtime.plain' }),
      environmentWith(),
      "call 0: target 'realtime.plain' has no WebSocket entry in the name map",
    ],
    [
      'a missing module',
      sessionInput(closingSession),
      environmentWith(null),
      "call 0: the SDK has no module resources/realtime/ws for target 'realtime.connect'",
    ],
    [
      'a missing class',
      sessionInput(closingSession),
      environmentWith({ OtherWS: FakeRealtimeWS }),
      "call 0: the SDK module resources/realtime/ws exports no class RealtimeWS for target 'realtime.connect'",
    ],
    [
      'a reconnect value other than continue',
      sessionInput(closingSession, { requestOptions: { reconnect: 'stop' } }),
      environmentWith(),
      "call 0: request option reconnect must be 'continue'",
    ],
    [
      'an unknown request option',
      sessionInput(closingSession, { requestOptions: { max_retries: 1 } }),
      environmentWith(),
      "call 0: unknown request option 'max_retries'",
    ],
    [
      'a request option the WebSocket class does not take (timeout)',
      sessionInput(closingSession, { requestOptions: { query: { a: '1' }, timeout: 10 } }),
      environmentWith(),
      "call 0: request option 'timeout' does not apply to a webSocketSession call",
    ],
  ])('%s is a fault (extra)', async (_case, input, environment, fault) => {
    const report = await runCalls({ default: Acme }, nameMap, input, environment);

    expect(report).toEqual({ outcomes: [{}], faults: [fault], logs: [] });
    expect(builtConnections).toEqual([]);
  });

  it('an unknown target is the outcome missing, not a fault (task 66)', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      sessionInput(closingSession, { target: 'realtime.nowhere' }),
      environmentWith(),
    );

    expect(report).toEqual({ outcomes: [{ missing: true }], faults: [], logs: [] });
    expect(importedPaths).toEqual([]);
  });

  it('a session passes only query and reconnect to the class (task 65 concern 6)', async () => {
    await runCalls(
      { default: Acme },
      nameMap,
      sessionInput([{ close: 1000 }], { requestOptions: { query: { a: '1' } } }),
      environmentWith(),
    );

    expect(builtConnections[0]?.options).toEqual({ query: { a: '1' } });
  });

  it('a WebSocket target outside a webSocketSession call is a fault (task 66)', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      { ...sessionInput([]), calls: [{ target: 'realtime.connect', mode: 'await' }] },
      environmentWith(),
    );

    expect(report).toEqual({
      outcomes: [{}],
      faults: [
        "call 0: target 'realtime.connect' is a WebSocket class, which only a webSocketSession call reaches",
      ],
      logs: [],
    });
  });
});
