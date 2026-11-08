import { ConformanceCallShape } from './conformance-call-shape';
import { toDriverError } from './error-kind';
import type { ICallContext } from './interfaces/i-call-context';
import type { IConformanceMethodName } from './interfaces/i-conformance-method-name';
import type { IConformanceNamePair } from './interfaces/i-conformance-name-pair';
import type { IJsonObject, JsonValue } from './interfaces/i-json-value';
import type { IModeRun } from './interfaces/i-mode-run';
import type { IPreparedWebSocketSession } from './interfaces/i-prepared-web-socket-session';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type {
  ISdkReconnectOptions,
  ISdkWebSocketConnection,
  ISdkWebSocketMessage,
  SdkWebSocketOptions,
  SdkWebSocketClass,
} from './interfaces/i-sdk-web-socket';
import type { IWebSocketSessionState } from './interfaces/i-web-socket-session-state';
import type { IWebSocketStep } from './interfaces/i-web-socket-step';
import { mapOptionNames } from './option-names';

/** The neutral request option that asks a session to reconnect. */
const reconnectOptionName = 'reconnect';
/** The one value `reconnect` takes: reconnect with the same query and headers. */
const reconnectContinue = 'continue';
/**
 * The runtime's reconnect options for `reconnect: continue`. A handler that returns nothing reconnects
 * with the same query and headers (`WebSocketConnection.askToReconnect`, task 76); the runtime has no
 * `true` result, so the brief's "handler returning `true`" is this.
 */
const continueReconnecting: ISdkReconnectOptions = { onReconnecting: () => undefined };
/**
 * The request options a WebSocket class takes (task 76's `WebSocketConnectionOptions`): `headers`,
 * `timeout`, `max_retries` and the others the class would ignore are refused, not passed.
 */
const sessionOptionNames: ReadonlySet<string> = new Set(['query', reconnectOptionName]);
/**
 * How long a `waitForReconnecting` step waits for a `reconnecting` item before it is a fault. It is
 * well inside the runner's 60 s scenario timeout, so the fault names the step instead of a timeout.
 */
const reconnectingWaitMs = 10_000;

/**
 * Narrows a module's export to a WebSocket class.
 *
 * @param value - the export.
 * @returns whether it is a function.
 */
function isWebSocketClass(value: unknown): value is SdkWebSocketClass {
  return typeof value === 'function';
}

/**
 * Maps a session's request options to the SDK's names, with `reconnect: continue` replaced by its
 * handler. Only `query` and `reconnect` reach the class (task 65 concern 6).
 *
 * @param requestOptions - the options by neutral name.
 * @param pairs - the name map's request option pairs.
 * @returns the options the class is built with, or the faults.
 */
function mapSessionOptions(
  requestOptions: IJsonObject,
  pairs: readonly IConformanceNamePair[],
): SdkWebSocketOptions | string[] {
  const reconnect = requestOptions[reconnectOptionName];
  if (reconnect !== undefined && reconnect !== reconnectContinue) {
    return [`request option reconnect must be '${reconnectContinue}'`];
  }
  const mapped = mapOptionNames(requestOptions, pairs);
  if (mapped.unknownNames.length > 0) {
    return mapped.unknownNames.map((name) => `unknown request option '${name}'`);
  }
  const ignored = Object.keys(requestOptions).filter((name) => !sessionOptionNames.has(name));
  if (ignored.length > 0) {
    return ignored.map(
      (name) => `request option '${name}' does not apply to a webSocketSession call`,
    );
  }
  // Found whenever `reconnect` was given, because the mapping above knew its name.
  const reconnectTarget = pairs.find((pair) => pair.neutral === reconnectOptionName)?.target;
  return reconnect === undefined || reconnectTarget === undefined
    ? mapped.options
    : { ...mapped.options, [reconnectTarget]: continueReconnecting };
}

/**
 * Resolves a `webSocketSession` call against its name-map entry.
 *
 * @param client - the built client.
 * @param method - the call's name-map entry, which must be a `webSocket` entry with its class, and
 *   with its browser class when the call sets `browser`.
 * @param call - the call.
 * @param context - the request option names, and how the class's module is imported.
 * @returns the session ready to run, or the faults that stop it running.
 */
export function prepareWebSocketSession(
  client: object,
  method: IConformanceMethodName,
  call: IScenarioCall,
  context: ICallContext,
): IPreparedWebSocketSession | string[] {
  if (method.callShape !== ConformanceCallShape.webSocket || method.webSocketEntry === null) {
    return [`target '${call.target}' has no WebSocket entry in the name map`];
  }
  const entry = call.browser === true ? method.browserWebSocketEntry : method.webSocketEntry;
  if (entry === null) {
    return [`target '${call.target}' has no browser WebSocket class in the name map`];
  }
  const options = mapSessionOptions(call.requestOptions ?? {}, context.requestOptionNames);
  if (Array.isArray(options)) {
    return options;
  }
  const steps = call.session ?? [];
  return { target: call.target, client, entry, options, steps, environment: context };
}

/**
 * Applies one item of the connection's iteration to the session's state.
 *
 * @param state - the state, changed in place.
 * @param item - the item; `error` items change nothing.
 */
function applyItem(state: IWebSocketSessionState, item: ISdkWebSocketMessage): void {
  if (item.type === 'message') {
    state.received.push(item.message ?? null);
  } else if (item.type === 'reconnecting') {
    state.unawaitedReconnectings += 1;
  } else if (item.type === 'reconnected') {
    state.reconnects += 1;
  } else if (item.type === 'close') {
    state.closeCode = item.code ?? null;
    state.isClosed = true;
  }
}

/**
 * Reads items until `isDone` holds or the iteration ends.
 *
 * @param items - the connection's one iterator.
 * @param state - the state, changed in place.
 * @param isDone - whether the read has what it waits for.
 */
async function readItems(
  items: AsyncIterator<ISdkWebSocketMessage>,
  state: IWebSocketSessionState,
  isDone: () => boolean,
): Promise<void> {
  while (!state.isClosed && !isDone()) {
    const next = await items.next();
    if (next.done === true) {
      state.isClosed = true;
    } else {
      applyItem(state, next.value);
    }
  }
}

/**
 * Reads items until a `reconnecting` item not yet waited for has arrived, or the iteration closes,
 * within {@link reconnectingWaitMs}.
 *
 * @remarks
 * When the wait runs out, the read started here is left pending; the caller stops reading the
 * connection and closes it, so the item it may still take is never needed.
 *
 * @param items - the connection's one iterator.
 * @param state - the state, changed in place; one unawaited `reconnecting` item is consumed.
 * @returns whether the wait ended before its bound.
 */
async function waitForReconnecting(
  items: AsyncIterator<ISdkWebSocketMessage>,
  state: IWebSocketSessionState,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), reconnectingWaitMs);
  });
  const read = readItems(items, state, () => state.unawaitedReconnectings > 0).then(() => true);
  const isInTime = await Promise.race([read, expired]);
  clearTimeout(timer);
  if (isInTime && state.unawaitedReconnectings > 0) {
    state.unawaitedReconnectings -= 1;
  }
  return isInTime;
}

/**
 * Runs one client step.
 *
 * @param connection - the connection.
 * @param items - the connection's one iterator.
 * @param step - the step.
 * @param state - the state, changed in place.
 * @returns the fault that stops the session, or `null`.
 */
async function runClientStep(
  connection: ISdkWebSocketConnection,
  items: AsyncIterator<ISdkWebSocketMessage>,
  step: IWebSocketStep,
  state: IWebSocketSessionState,
): Promise<string | null> {
  if (step.receive !== undefined) {
    const total = state.received.length + step.receive;
    await readItems(items, state, () => state.received.length >= total);
  } else if (step.waitMs !== undefined) {
    const waitMs = step.waitMs;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  } else if (step.waitForReconnecting !== undefined) {
    if (!(await waitForReconnecting(items, state))) {
      return `no reconnecting item arrived within ${reconnectingWaitMs} ms`;
    }
  } else if (step.close !== undefined) {
    connection.close({ code: step.close, reason: '' });
  } else {
    connection.send(step.send ?? null);
  }
  return null;
}

/**
 * Runs the client's steps in order; a close read during a `receive` or a `waitForReconnecting` ends
 * the run early. A step's fault closes the connection with 1000 and ends the run.
 *
 * @param connection - the connection.
 * @param items - the connection's one iterator.
 * @param steps - the client's steps.
 * @param state - the state, changed in place.
 * @returns the fault that stopped the session, or `null`.
 */
async function runClientSteps(
  connection: ISdkWebSocketConnection,
  items: AsyncIterator<ISdkWebSocketMessage>,
  steps: readonly IWebSocketStep[],
  state: IWebSocketSessionState,
): Promise<string | null> {
  for (const step of steps) {
    if (state.isClosed) {
      return null;
    }
    const fault = await runClientStep(connection, items, step, state);
    if (fault !== null) {
      connection.close({ code: 1000, reason: '' });
      return fault;
    }
  }
  return null;
}

/**
 * Imports the module of a session's class and reads the class from it.
 *
 * @param prepared - the session.
 * @returns the class, or the fault when the module or the class is missing.
 */
async function importWebSocketClass(
  prepared: IPreparedWebSocketSession,
): Promise<SdkWebSocketClass | string> {
  const { entry, target } = prepared;
  let sdkModule: object;
  try {
    sdkModule = await prepared.environment.importSdkModule(entry.modulePath);
  } catch {
    return `the SDK has no module ${entry.modulePath} for target '${target}'`;
  }
  const exported: unknown = Reflect.get(sdkModule, entry.className);
  if (!isWebSocketClass(exported)) {
    const subject = `the SDK module ${entry.modulePath} exports no class ${entry.className}`;
    return `${subject} for target '${target}'`;
  }
  return exported;
}

/**
 * Runs a `webSocketSession` call: imports the target's class, builds it with the client and the
 * options, runs the steps, then reads on to the `close` item.
 *
 * @remarks
 * - The class is reached by a dynamic `import()` of `build/sdk/src/<modulePath>`, never statically; a
 *   missing module or class is a fault.
 * - The connection's iterator is taken at once, before any step, because the runtime hands an item
 *   only to an iterator that exists when it is published.
 * - `receive: n` counts `message` items only; `reconnects` counts `reconnected` items; a
 *   `waitForReconnecting` step waits for a `reconnecting` item, and gives up with a fault after
 *   {@link reconnectingWaitMs}; `error` items are not reported.
 * - The result is `{ received, closeCode, reconnects }`. A constructor or iterator that throws is the
 *   error outcome.
 * - After the steps it waits for the `close` item with no bound of its own. A scenario in which
 *   neither side closes runs until the runner's scenario timeout, which reports it.
 *
 * @param prepared - the session.
 * @returns how it ended, or the fault.
 */
export async function runWebSocketSession(prepared: IPreparedWebSocketSession): Promise<IModeRun> {
  const webSocketClass = await importWebSocketClass(prepared);
  if (typeof webSocketClass === 'string') {
    return { outcome: {}, fault: webSocketClass };
  }
  const state: IWebSocketSessionState = {
    received: [],
    closeCode: null,
    reconnects: 0,
    unawaitedReconnectings: 0,
    isClosed: false,
  };
  try {
    const connection = new webSocketClass(prepared.client, prepared.options);
    const items = connection[Symbol.asyncIterator]();
    const fault = await runClientSteps(connection, items, prepared.steps, state);
    if (fault !== null) {
      return { outcome: {}, fault };
    }
    await readItems(items, state, () => false);
  } catch (caught) {
    return { outcome: { error: toDriverError(caught) } };
  }
  const result: JsonValue = {
    received: state.received,
    closeCode: state.closeCode,
    reconnects: state.reconnects,
  };
  return { outcome: { result } };
}
