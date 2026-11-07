import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runCalls } from './call-runner';
import { ConformanceCallShape } from './conformance-call-shape';
import { ErrorKind } from './error-kind';
import type { IBrowserLikeGlobals } from './interfaces/i-browser-like-globals';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { IDriverLogger } from './interfaces/i-driver-logger';
import type { IJsonObject } from './interfaces/i-json-value';
import type { IRunEnvironment } from './interfaces/i-run-environment';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { SdkClientOptions } from './interfaces/i-sdk-module';

/** The run's folder, where `downloadToFile` writes `download.bin`; removed after the spec. */
const runDirectory = mkdtempSync(join(tmpdir(), 'stainlex-driver-run-'));
/** The run's environment: its folder, and an importer these calls never reach. */
const runEnvironment: IRunEnvironment = {
  runDirectory,
  now: () => 0,
  importSdkModule: (modulePath) => Promise.reject(new Error(`no module ${modulePath}`)),
};
/** The byte cycle's modulus: byte `i` of the cycle is `i mod 251`, as the harness defines it. */
const byteCycleModulus = 251;

afterAll(() => {
  rmSync(runDirectory, { recursive: true, force: true });
});

/** The arguments of every SDK method call, in call order. */
let receivedArguments: unknown[][];
/** The `this` of every SDK method call, in call order. */
let receivedOwners: unknown[];
/** The options every client was built with, in build order. */
let receivedOptions: SdkClientOptions[];
/** The `accounts` resource of the client built last. */
let builtAccounts: unknown;

/** What every fake method answers: `created` is undefined, so the JSON round trip drops it. */
const account = { id: 'acc_1', created: undefined, nested: { at: 1 } };
/** {@link account} as the report carries it. */
const accountResult = { id: 'acc_1', nested: { at: 1 } };

/** One resource of the fake SDK, whose method records how it was called. */
class AccountsResource {
  retrieve(...args: unknown[]): Promise<typeof account> {
    receivedArguments.push(args);
    receivedOwners.push(this);
    return Promise.resolve(account);
  }
}

/** The fake SDK's client class, standing in for the default export of `src/index.ts`. */
class Acme {
  readonly accounts = new AccountsResource();
  readonly cards = new AccountsResource();

  constructor(options: SdkClientOptions) {
    receivedOptions.push(options);
    builtAccounts = this.accounts;
  }

  /** The client's `post` verb helper, recording its path and options and the client it ran on. */
  post(path: unknown, options: unknown): Promise<typeof account> {
    receivedArguments.push([path, options]);
    receivedOwners.push(this);
    return Promise.resolve(account);
  }
}

/**
 * Narrows an option to the recording logger.
 *
 * @param value the option
 * @returns whether it has a `debug` method
 */
function isDriverLogger(value: unknown): value is IDriverLogger {
  return (
    typeof value === 'object' && value !== null && typeof Reflect.get(value, 'debug') === 'function'
  );
}

/** A client that logs through the `logger` option it is given, as a generated client does. */
class AcmeLogging extends Acme {
  constructor(options: SdkClientOptions) {
    super({});
    const { logger } = options;
    if (isDriverLogger(logger)) {
      logger.debug('[log_1] sending request', { headers: { authorization: '***' } });
    }
  }
}

/** Whether each `AcmeBrowserProbe` saw a browser-like runtime when it was constructed. */
const browserLikeAtConstruction: boolean[] = [];

/** A client class that records whether `window.document` and `navigator` exist as it is built. */
class AcmeBrowserProbe extends Acme {
  constructor(options: SdkClientOptions) {
    super(options);
    const globals: IBrowserLikeGlobals = globalThis;
    browserLikeAtConstruction.push(
      globals.window?.document !== undefined && globals.navigator !== undefined,
    );
  }
}

/** The client error a generated SDK throws for a missing required option. */
class AcmeError extends Error {}

/** A client class whose constructor throws, as one does when a required option is missing. */
class AcmeMissingKey extends Acme {
  constructor(options: SdkClientOptions) {
    super(options);
    throw new AcmeError('The ACME_API_KEY environment variable is missing or empty');
  }
}

/** A client whose method resolves to nothing, as a 204 does. */
class AcmeEmpty extends Acme {
  override readonly accounts = Object.assign(new AccountsResource(), {
    retrieve: (): Promise<undefined> => Promise.resolve(undefined),
  });
}

/** A client whose method rejects with a plain TypeError, as a failed `fetch` does. */
class AcmeFailing extends Acme {
  override readonly accounts = Object.assign(new AccountsResource(), {
    retrieve: (): Promise<never> => Promise.reject(new TypeError('fetch failed')),
  });
}

const accountsRetrieve = {
  neutral: 'accounts.retrieve',
  memberPath: ['accounts', 'retrieve'],
  positionalArguments: ['account_id'],
  hasParamsArgument: false,
  callShape: ConformanceCallShape.request,
  hasRequestOptionsArgument: true,
  webSocketEntry: null,
  browserWebSocketEntry: null,
};

const nameMap: IConformanceNameMap = {
  clientOptions: [
    { neutral: 'api_key', target: 'apiKey' },
    { neutral: 'base_url', target: 'baseURL' },
  ],
  requestOptions: [{ neutral: 'max_retries', target: 'maxRetries' }],
  methods: [
    accountsRetrieve,
    {
      neutral: 'cards.retrieve',
      memberPath: ['cards', 'retrieve'],
      positionalArguments: ['account_id'],
      hasParamsArgument: true,
      callShape: ConformanceCallShape.request,
      hasRequestOptionsArgument: true,
      webSocketEntry: null,
      browserWebSocketEntry: null,
    },
  ],
};

/**
 * Builds the driver input for some calls.
 *
 * @param calls the scenario's calls
 * @param clientOptions the client options by neutral name
 * @returns the input
 */
function inputOf(
  calls: IScenarioCall[],
  clientOptions: IJsonObject = { api_key: 'k' },
): IDriverInput {
  return {
    serverOrigin: 'http://127.0.0.1:4555',
    fixtureHostSuffix: '.conformance.invalid',
    clientOptions,
    calls,
  };
}

/**
 * A call to `accounts.retrieve` for `acc_1`.
 *
 * @param overrides fields that replace the defaults
 * @returns the call
 */
function retrieveCall(overrides: Partial<IScenarioCall> = {}): IScenarioCall {
  return {
    target: 'accounts.retrieve',
    args: { account_id: 'acc_1' },
    mode: 'await',
    ...overrides,
  };
}

beforeEach(() => {
  receivedArguments = [];
  receivedOwners = [];
  receivedOptions = [];
  builtAccounts = undefined;
});

describe('runCalls', () => {
  it("await calls retrieve('acc_1', options) without a params argument, and retrieve('acc_1', {page_size: 2}, options) with one", async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([
        retrieveCall({ requestOptions: { max_retries: 0 } }),
        retrieveCall({ target: 'cards.retrieve', args: { account_id: 'acc_1', page_size: 2 } }),
      ]),
      runEnvironment,
    );

    expect(receivedOptions).toEqual([{ apiKey: 'k' }]);
    expect(receivedArguments).toEqual([
      ['acc_1', { maxRetries: 0 }],
      ['acc_1', { page_size: 2 }, {}],
    ]);
    expect(report).toEqual({
      outcomes: [{ result: accountResult }, { result: accountResult }],
      faults: [],
      logs: [],
    });
  });

  it('calls the method on its owning resource', async () => {
    await runCalls({ default: Acme }, nameMap, inputOf([retrieveCall()]), runEnvironment);

    expect(receivedOwners).toEqual([builtAccounts]);
    expect(receivedOwners[0]).toBe(builtAccounts);
  });

  it('an awaited undefined is reported as null', async () => {
    const report = await runCalls(
      { default: AcmeEmpty },
      nameMap,
      inputOf([retrieveCall()]),
      runEnvironment,
    );

    expect(report.outcomes).toEqual([{ result: null }]);
  });

  it('a rejected call is an error outcome, classified by kind', async () => {
    const report = await runCalls(
      { default: AcmeFailing },
      nameMap,
      inputOf([retrieveCall()]),
      runEnvironment,
    );

    expect(report.outcomes).toEqual([
      {
        error: {
          kind: ErrorKind.client,
          className: 'TypeError',
          message: 'fetch failed',
          status: null,
          requestID: null,
          errorClass: null,
        },
      },
    ]);
  });

  it('a constructor that throws gives every call the error outcome, kind client, and runs no method', async () => {
    const report = await runCalls(
      { default: AcmeMissingKey },
      nameMap,
      inputOf([retrieveCall(), retrieveCall({ target: 'cards.retrieve' })]),
      runEnvironment,
    );
    const error = {
      kind: ErrorKind.client,
      className: 'AcmeError',
      message: 'The ACME_API_KEY environment variable is missing or empty',
      status: null,
      requestID: null,
      errorClass: null,
    };

    expect(report).toEqual({ outcomes: [{ error }, { error }], faults: [], logs: [] });
    expect(receivedArguments).toEqual([]);
  });

  it('an unknown target is the outcome missing, not a fault, and no method runs (task 66)', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ target: 'accounts.nope' })]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ missing: true }], faults: [], logs: [] });
    expect(receivedArguments).toEqual([]);
  });

  it("a post target the name map lacks calls the client's post(path, {body, query, ...options})", async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([
        {
          target: 'post',
          args: { path: '/undocumented', body: { a: 1 }, query: { q: 'x' } },
          requestOptions: { max_retries: 0 },
          mode: 'await',
        },
        { target: 'post', args: { path: '/bare' }, mode: 'await' },
      ]),
      runEnvironment,
    );

    expect(receivedArguments).toEqual([
      ['/undocumented', { body: { a: 1 }, query: { q: 'x' }, maxRetries: 0 }],
      ['/bare', {}],
    ]);
    expect(receivedOwners.map((owner) => owner instanceof Acme && owner.accounts)).toEqual([
      builtAccounts,
      builtAccounts,
    ]);
    expect(report).toEqual({
      outcomes: [{ result: accountResult }, { result: accountResult }],
      faults: [],
      logs: [],
    });
  });

  it('a verb target without a text path, or one the client lacks, is a fault, and no method runs', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([
        { target: 'post', args: { body: { a: 1 } }, mode: 'await' },
        { target: 'put', args: { path: '/x' }, mode: 'await' },
      ]),
      runEnvironment,
    );

    expect(report.faults).toEqual([
      "call 0: target 'post' needs a text args.path",
      "call 1: the SDK has no method put for target 'put'",
    ]);
    expect(report.outcomes).toEqual([{}, {}]);
    expect(receivedArguments).toEqual([]);
  });

  it('a faulted call reports {} and the calls after it still run', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ requestOptions: { retries: 1 } }), retrieveCall()]),
      runEnvironment,
    );

    expect(report.outcomes).toEqual([{}, { result: accountResult }]);
    expect(receivedArguments).toEqual([['acc_1', {}]]);
  });

  it('a member path the SDK lacks is a fault', async () => {
    const report = await runCalls(
      { default: Acme },
      { ...nameMap, methods: [{ ...accountsRetrieve, memberPath: ['accounts', 'missing'] }] },
      inputOf([retrieveCall()]),
      runEnvironment,
    );

    expect(report.faults).toEqual([
      "call 0: the SDK has no method accounts.missing for target 'accounts.retrieve'",
    ]);
    expect(report.outcomes).toEqual([{}]);
  });

  it('an unknown request option is a fault', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ requestOptions: { retries: 1 } })]),
      runEnvironment,
    );

    expect(report.faults).toEqual(["call 0: unknown request option 'retries'"]);
    expect(report.outcomes).toEqual([{}]);
    expect(receivedArguments).toEqual([]);
  });

  it('an unknown client option is a fault, and no client is built and no call runs', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall()], { api_key: 'k', region: 'eu' }),
      runEnvironment,
    );

    expect(report).toEqual({
      outcomes: [{}],
      faults: ["unknown client option 'region'"],
      logs: [],
    });
    expect(receivedOptions).toEqual([]);
  });

  it('captureLogs builds the client with a recording logger, whose lines are the report logs (M2a task 34)', async () => {
    const captured = await runCalls(
      { default: AcmeLogging },
      nameMap,
      { ...inputOf([retrieveCall()]), captureLogs: true },
      runEnvironment,
    );
    const quiet = await runCalls(
      { default: AcmeLogging },
      nameMap,
      inputOf([retrieveCall()]),
      runEnvironment,
    );

    expect(captured.logs).toEqual([
      "debug [log_1] sending request { headers: { authorization: '***' } }",
    ]);
    expect(quiet.logs).toEqual([]);
  });

  it('browserLike gives the runtime a window with a document, and a navigator, before the client is built (M2c task 117)', async () => {
    try {
      await runCalls(
        { default: AcmeBrowserProbe },
        nameMap,
        inputOf([retrieveCall()]),
        runEnvironment,
      );
      await runCalls(
        { default: AcmeBrowserProbe },
        nameMap,
        { ...inputOf([retrieveCall()]), browserLike: true },
        runEnvironment,
      );
    } finally {
      Reflect.deleteProperty(globalThis, 'window');
    }

    expect(browserLikeAtConstruction).toEqual([false, true]);
  });

  it('a mode this driver does not run is a fault', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ mode: 'stream' })]),
      runEnvironment,
    );

    expect(report.faults).toEqual(["call 0: mode 'stream' is not available in this driver"]);
    expect(report.outcomes).toEqual([{}]);
  });
});

/** Resolves after the event loop has turned, so other started calls can run. */
function turnEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 5);
  });
}

/** Thrown, as the SDK does, when the caller's signal aborts. */
class APIUserAbortError extends Error {}

/** A page of the fake SDK, as `AbstractPage` exposes it. */
class FakePage {
  constructor(
    private readonly items: number[],
    private readonly next: FakePage | null,
    private readonly requested: number[],
  ) {}

  getPaginatedItems(): number[] {
    return this.items;
  }

  hasNextPage(): boolean {
    return this.next !== null;
  }

  getNextPage(): Promise<FakePage> {
    this.requested.push(1);
    return Promise.resolve(this.next ?? this);
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<number> {
    yield* this.items;
    if (this.next !== null) {
      yield* this.next;
    }
  }
}

/** Builds a client whose `accounts.retrieve` is the given method. */
function clientWith(
  retrieve: (...args: unknown[]) => unknown,
): new (options: SdkClientOptions) => Acme {
  return class extends Acme {
    override readonly accounts = Object.assign(new AccountsResource(), { retrieve });
  };
}

describe('runCalls, the iterate, page, abort, concurrent and withResponse modes', () => {
  it('iterateAll collects [1, 2, 3] across two pages', async () => {
    const page = new FakePage([1, 2], new FakePage([3], null, []), []);
    const client = clientWith(() => page);

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'iterateAll' })]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ result: [1, 2, 3] }], faults: [], logs: [] });
  });

  it('pages returns [[1, 2], [3]] and calls getNextPage once', async () => {
    const requested: number[] = [];
    const page = new FakePage([1, 2], new FakePage([3], null, requested), requested);
    const client = clientWith(() => Promise.resolve(page));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'pages' })]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ result: [[1, 2], [3]] }], faults: [], logs: [] });
    expect(requested).toEqual([1]);
  });

  it('abortAfterMs 20 passes a signal that aborts, and the rejection is abort', async () => {
    const signals: AbortSignal[] = [];
    const client = clientWith((...args) => {
      const options = args[args.length - 1];
      const signal: unknown =
        typeof options === 'object' && options !== null
          ? Reflect.get(options, 'signal')
          : undefined;
      if (!(signal instanceof AbortSignal)) {
        return Promise.reject(new Error('no signal in the request options'));
      }
      signals.push(signal);
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new APIUserAbortError('Request was aborted.'));
        });
      });
    });

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'abortAfterMs', abortAfterMs: 20 })]),
      runEnvironment,
    );

    expect(signals[0]?.aborted).toBe(true);
    expect(report.outcomes[0]?.error?.kind).toBe(ErrorKind.abort);
    expect(report.faults).toEqual([]);
  });

  it('concurrent 3 has three calls in flight at once and returns three runs', async () => {
    let inFlight = 0;
    let mostInFlight = 0;
    const client = clientWith(async () => {
      inFlight += 1;
      mostInFlight = Math.max(mostInFlight, inFlight);
      await turnEventLoop();
      inFlight -= 1;
      return account;
    });

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'concurrent', concurrency: 3 })]),
      runEnvironment,
    );

    expect(mostInFlight).toBe(3);
    expect(report.outcomes).toEqual([
      { runs: [{ result: accountResult }, { result: accountResult }, { result: accountResult }] },
    ]);
  });

  it("withResponse returns data and {status: 201, headers: {x-a: '1'}}", async () => {
    const client = clientWith(() =>
      Object.assign(Promise.resolve(account), {
        withResponse: () =>
          Promise.resolve({
            data: account,
            response: new Response(null, { status: 201, headers: { 'X-A': '1' } }),
          }),
      }),
    );

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'withResponse' })]),
      runEnvironment,
    );

    expect(report.outcomes).toEqual([
      { result: accountResult, response: { status: 201, headers: { 'x-a': '1' } } },
    ]);
  });

  it('withResponse missing is a fault', async () => {
    const client = clientWith(() => Promise.resolve(account));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'withResponse' })]),
      runEnvironment,
    );

    expect(report.faults).toEqual(['call 0: withResponse is not available on this SDK']);
    expect(report.outcomes).toEqual([{}]);
  });

  it('withResponse missing on a call that rejects is a fault, with no unhandled rejection', async () => {
    const client = clientWith(() => Promise.reject(new TypeError('fetch failed')));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'withResponse' })]),
      runEnvironment,
    );
    await turnEventLoop();

    expect(report.faults).toEqual(['call 0: withResponse is not available on this SDK']);
  });

  it('withResponse passes the request options as the last argument', async () => {
    const client = clientWith((...args) => {
      receivedArguments.push(args);
      return Object.assign(Promise.resolve(account), {
        withResponse: () =>
          Promise.resolve({ data: account, response: new Response(null, { status: 200 }) }),
      });
    });

    await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'withResponse', requestOptions: { max_retries: 0 } })]),
      runEnvironment,
    );

    expect(receivedArguments).toEqual([['acc_1', { maxRetries: 0 }]]);
  });

  it('iterateAll awaits a promise that resolves to a page, and collects [1, 2, 3]', async () => {
    const page = new FakePage([1, 2], new FakePage([3], null, []), []);
    const client = clientWith(() => Promise.resolve(page));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'iterateAll' })]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ result: [1, 2, 3] }], faults: [], logs: [] });
  });

  it('iterateAll over a call that rejects is an error outcome', async () => {
    const client = clientWith(() => Promise.reject(new TypeError('fetch failed')));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'iterateAll' })]),
      runEnvironment,
    );

    expect(report.outcomes[0]?.error?.className).toBe('TypeError');
    expect(report.faults).toEqual([]);
  });

  it.each([
    ['abortAfterMs', 'call 0: mode abortAfterMs needs abortAfterMs'],
    ['concurrent', 'call 0: mode concurrent needs concurrency'],
  ])('mode %s without its number is a fault, and no method runs', async (mode, fault) => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ mode })]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{}], faults: [fault], logs: [] });
    expect(receivedArguments).toEqual([]);
  });

  it('concurrent runs each get their own copies of the arguments and options', async () => {
    const client = clientWith((...args) => {
      receivedArguments.push(args);
      return Promise.resolve(account);
    });

    await runCalls(
      { default: client },
      nameMap,
      inputOf([
        retrieveCall({
          target: 'cards.retrieve',
          args: { account_id: 'acc_1', page_size: 2 },
          mode: 'concurrent',
          concurrency: 2,
          requestOptions: { max_retries: 0 },
        }),
      ]),
      runEnvironment,
    );

    const [first, second] = receivedArguments;
    expect(first).toEqual(second);
    expect(first?.[1]).not.toBe(second?.[1]);
    expect(first?.[2]).not.toBe(second?.[2]);
  });
});

/**
 * Builds an async iterable over `items` whose iterator records each `return()` call, as the SDK's
 * `Stream` releases its connection there.
 *
 * @param items - the items it yields, in order.
 * @param returned - receives one entry per `return()` call.
 * @returns the iterable.
 */
function streamOf(items: unknown[], returned: number[]): AsyncIterable<unknown> {
  return {
    [Symbol.asyncIterator]: (): AsyncIterator<unknown> => {
      let position = 0;
      return {
        next: (): Promise<IteratorResult<unknown>> =>
          Promise.resolve(
            position < items.length
              ? { done: false, value: items[(position += 1) - 1] }
              : { done: true, value: undefined },
          ),
        return: (): Promise<IteratorResult<unknown>> => {
          returned.push(position);
          return Promise.resolve({ done: true, value: undefined });
        },
      };
    },
  };
}

describe('runCalls, the consumeStream mode', () => {
  it('consumeStream collects [1, 2, 3]', async () => {
    const client = clientWith(() => Promise.resolve(streamOf([1, 2, 3], [])));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'consumeStream' })]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ result: [1, 2, 3] }], faults: [], logs: [] });
  });

  it('breakAfter 1 returns [1] and calls return() on the iterator', async () => {
    const returned: number[] = [];
    const client = clientWith(() => Promise.resolve(streamOf([1, 2, 3], returned)));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'consumeStream', breakAfter: 1 })]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ result: [1] }], faults: [], logs: [] });
    expect(returned).toEqual([1]);
  });

  it('an error thrown mid-stream is the error outcome, and the items read before it are lost', async () => {
    async function* failingStream(): AsyncGenerator<number> {
      yield await Promise.resolve(1);
      throw new TypeError('terminated');
    }
    const client = clientWith(() => Promise.resolve(failingStream()));

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'consumeStream' })]),
      runEnvironment,
    );

    expect(report.outcomes[0]?.error?.className).toBe('TypeError');
    expect(report.outcomes[0]?.result).toBeUndefined();
    expect(report.faults).toEqual([]);
  });

  it('consumeStream over something that is not a stream is a fault', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ mode: 'consumeStream' })]),
      runEnvironment,
    );

    expect(report).toEqual({
      outcomes: [{}],
      faults: ['call 0: the call did not return something to iterate'],
      logs: [],
    });
  });
});

/**
 * Builds the byte cycle of a length, as the harness's `createByteCycle` does: byte `i` is `i mod 251`.
 *
 * @param length - how many bytes.
 * @returns the bytes.
 */
function byteCycleOf(length: number): Uint8Array {
  return Uint8Array.from({ length }, (_, index) => index % byteCycleModulus);
}

/**
 * Builds a response whose body is the byte cycle of `length`, in 16 KiB chunks, and records whether
 * the body was cancelled.
 *
 * @param length - the body's length.
 * @param cancelled - receives one entry when the body is cancelled.
 * @returns the response.
 */
function cycleResponse(length: number, cancelled: string[] = []): Response {
  const bytes = byteCycleOf(length);
  let offset = 0;
  const body = new ReadableStream<Uint8Array>({
    pull: (controller): void => {
      if (offset >= bytes.byteLength) {
        controller.close();
        return;
      }
      controller.enqueue(bytes.slice(offset, offset + 16_384));
      offset += 16_384;
    },
    cancel: (): void => {
      cancelled.push('cancelled');
    },
  });
  return new Response(body);
}

/**
 * Keeps the `signal` of a call's request options, its last argument.
 *
 * @param args - the arguments the SDK method was called with.
 * @param signals - receives the signal, when there is one.
 */
function recordSignal(args: unknown[], signals: AbortSignal[]): void {
  const options = args[args.length - 1];
  if (typeof options === 'object' && options !== null && 'signal' in options) {
    const { signal } = options;
    if (signal instanceof AbortSignal) {
      signals.push(signal);
    }
  }
}

/**
 * Hashes bytes.
 *
 * @param bytes - the bytes.
 * @returns the lower-case hex SHA-256.
 */
function sha256Of(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

describe('runCalls, the downloadToFile mode', () => {
  it("downloadToFile readBytes 65536 returns 65536 and the cycle's hash", async () => {
    const cancelled: string[] = [];
    const signals: AbortSignal[] = [];
    const client = clientWith((...args: unknown[]) => {
      recordSignal(args, signals);
      return Promise.resolve(cycleResponse(1_048_576, cancelled));
    });

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'downloadToFile', readBytes: 65_536 })]),
      runEnvironment,
    );

    const written = readFileSync(join(runDirectory, 'download.bin'));
    expect(report).toEqual({
      outcomes: [{ result: { bytesWritten: 65_536, sha256: sha256Of(byteCycleOf(65_536)) } }],
      faults: [],
      logs: [],
    });
    expect(written.byteLength).toBe(65_536);
    expect(signals.map((signal) => signal.aborted)).toEqual([true]);
    expect(cancelled).toEqual(['cancelled']);
  });

  it('downloadToFile without readBytes writes the whole body and does not abort (extra)', async () => {
    const signals: AbortSignal[] = [];
    const client = clientWith((...args: unknown[]) => {
      recordSignal(args, signals);
      return Promise.resolve(cycleResponse(40_000));
    });

    const report = await runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall({ mode: 'downloadToFile' })]),
      runEnvironment,
    );

    expect(report.outcomes).toEqual([
      { result: { bytesWritten: 40_000, sha256: sha256Of(byteCycleOf(40_000)) } },
    ]);
    expect(signals.map((signal) => signal.aborted)).toEqual([false]);
  });

  it('downloadToFile over something that is not a Response is a fault (extra)', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ mode: 'downloadToFile' })]),
      runEnvironment,
    );

    expect(report).toEqual({
      outcomes: [{}],
      faults: ['call 0: the call did not return a Response with a body'],
      logs: [],
    });
  });
});

describe('runCalls, a wait before a call (harness tasks 10 and 15, X10)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('a call with waitMs: 200 starts no earlier than 200 ms after the previous call settled', async () => {
    vi.useFakeTimers();
    const startedAt: number[] = [];
    const settledAt: number[] = [];
    const client = clientWith(() => {
      startedAt.push(Date.now());
      return new Promise((resolve) => {
        setTimeout(() => {
          settledAt.push(Date.now());
          resolve(account);
        }, 100);
      });
    });

    const running = runCalls(
      { default: client },
      nameMap,
      inputOf([retrieveCall(), retrieveCall({ waitMs: 200 })]),
      runEnvironment,
    );
    await vi.advanceTimersByTimeAsync(299);

    expect(startedAt).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(startedAt).toHaveLength(2);
    expect((startedAt[1] ?? 0) - (settledAt[0] ?? 0)).toBe(200);
    await vi.advanceTimersByTimeAsync(100);
    expect((await running).outcomes).toEqual([
      { result: accountResult },
      { result: accountResult },
    ]);
  });
});
