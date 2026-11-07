import { toDriverError } from './error-kind';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IConformanceNamePair } from './interfaces/i-conformance-name-pair';
import type { IConformanceWebSocketEntry } from './interfaces/i-conformance-web-socket-entry';
import type { IJsonObject, JsonValue } from './interfaces/i-json-value';
import type { IModeRun } from './interfaces/i-mode-run';
import type { IPreparedWebSocketSession } from './interfaces/i-prepared-web-socket-session';
import type { IRunEnvironment } from './interfaces/i-run-environment';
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
 * Narrows a name-map entry's `webSocketEntry` (written by task 66) to where the class lives.
 *
 * @param value - the member read from the entry.
 * @returns whether it holds a module path and a class name.
 */
function isWebSocketEntry(value: unknown): value is IConformanceWebSocketEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'modulePath') === 'string' &&
    typeof Reflect.get(value, 'className') === 'string'
  );
}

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
 * handler.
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
  // Found whenever `reconnect` was given, because the mapping above knew its name.
  const reconnectTarget = pairs.find((pair) => pair.neutral === reconnectOptionName)?.target;
  return reconnect === undefined || reconnectTarget === undefined
    ? mapped.options
    : { ...mapped.options, [reconnectTarget]: continueReconnecting };
}

/**
 * Resolves a `webSocketSession` call against the name map.
 *
 * @param client - the built client.
 * @param nameMap - the SDK's name map.
 * @param call - the call.
 * @param environment - how the class's module is imported.
 * @returns the session ready to run, or the faults that stop it running.
 */
export function prepareWebSocketSession(
  client: object,
  nameMap: IConformanceNameMap,
  call: IScenarioCall,
  environment: IRunEnvironment,
): IPreparedWebSocketSession | string[] {
  const method = nameMap.methods.find((candidate) => candidate.neutral === call.target);
  if (method === undefined) {
    return [`unknown target '${call.target}'`];
  }
  const entry: unknown = Reflect.get(method, 'webSocketEntry');
  if (!isWebSocketEntry(entry)) {
    return [`target '${call.target}' has no WebSocket entry in the name map`];
  }
  const options = mapSessionOptions(call.requestOptions ?? {}, nameMap.requestOptions);
  if (Array.isArray(options)) {
    return options;
  }
  return { target: call.target, client, entry, options, steps: call.session ?? [], environment };
}

/**
 * Applies one item of the connection's iteration to the session's state.
 *
 * @param state - the state, changed in place.
 * @param item - the item; `error` and `reconnecting` items change nothing.
 */
function applyItem(state: IWebSocketSessionState, item: ISdkWebSocketMessage): void {
  if (item.type === 'message') {
    state.received.push(item.message ?? null);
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
 * Runs the client's steps in order; a close read during a `receive` ends the run early.
 *
 * @param connection - the connection.
 * @param items - the connection's one iterator.
 * @param steps - the client's steps.
 * @param state - the state, changed in place.
 */
async function runClientSteps(
  connection: ISdkWebSocketConnection,
  items: AsyncIterator<ISdkWebSocketMessage>,
  steps: readonly IWebSocketStep[],
  state: IWebSocketSessionState,
): Promise<void> {
  for (const step of steps) {
    if (state.isClosed) {
      return;
    }
    if (step.receive !== undefined) {
      const total = state.received.length + step.receive;
      await readItems(items, state, () => state.received.length >= total);
    } else if (step.waitMs !== undefined) {
      const waitMs = step.waitMs;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    } else if (step.close !== undefined) {
      connection.close({ code: step.close, reason: '' });
    } else {
      connection.send(step.send ?? null);
    }
  }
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
 * - `receive: n` counts `message` items only; `reconnects` counts `reconnected` items; `error` and
 *   `reconnecting` items are not reported.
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
    isClosed: false,
  };
  try {
    const connection = new webSocketClass(prepared.client, prepared.options);
    const items = connection[Symbol.asyncIterator]();
    await runClientSteps(connection, items, prepared.steps, state);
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
