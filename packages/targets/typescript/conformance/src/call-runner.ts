import { formatWithOptions } from 'node:util';

import {
  runAbortAfterMsMode,
  runAwaitMode,
  runConcurrentMode,
  runConsumeStreamMode,
  runDownloadToFileMode,
  runIterateAllMode,
  runPagesMode,
  runWithResponseMode,
} from './call-modes';
import { ConformanceCallShape } from './conformance-call-shape';
import { toDriverError } from './error-kind';
import { checkFileArguments } from './file-arguments';
import type { ICallContext } from './interfaces/i-call-context';
import type { IBrowserLikeGlobals } from './interfaces/i-browser-like-globals';
import type { ICallRunReport } from './interfaces/i-call-run-report';
import type { IConformanceMethodName } from './interfaces/i-conformance-method-name';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IDriverCallOutcome } from './interfaces/i-driver-call-outcome';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { IDriverLogger } from './interfaces/i-driver-logger';
import type { JsonValue } from './interfaces/i-json-value';
import type { IModeRun, ModeRunner } from './interfaces/i-mode-run';
import type { IPreparedCall } from './interfaces/i-prepared-call';
import type { IRunEnvironment } from './interfaces/i-run-environment';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { SdkMethod } from './interfaces/i-sdk-method';
import type { ISdkModule, SdkClientOptions } from './interfaces/i-sdk-module';
import { mapOptionNames } from './option-names';
import { prepareWebSocketSession, runWebSocketSession } from './web-socket-session';
import { applyWebhookSigning } from './webhook-signer';

/**
 * The modes this driver runs, by the text of the harness's `CallMode`, each with its runner. A mode
 * not listed is a fault.
 */
const modeRunners: ReadonlyMap<string, ModeRunner> = new Map<string, ModeRunner>([
  ['await', async (prepared): Promise<IModeRun> => ({ outcome: await runAwaitMode(prepared) })],
  ['iterateAll', runIterateAllMode],
  ['pages', runPagesMode],
  [
    'abortAfterMs',
    async (prepared): Promise<IModeRun> => ({ outcome: await runAbortAfterMsMode(prepared) }),
  ],
  [
    'concurrent',
    async (prepared): Promise<IModeRun> => ({ outcome: await runConcurrentMode(prepared) }),
  ],
  ['withResponse', runWithResponseMode],
  ['consumeStream', runConsumeStreamMode],
  ['downloadToFile', runDownloadToFileMode],
]);

/** A call's target resolved against the client: everything a prepared call holds but the call. */
type ResolvedTarget = Omit<IPreparedCall, 'call' | 'context'>;

/**
 * The modes that abort a call through a `signal` in its request options, which a method without the
 * options argument (a webhook-unwrap method) cannot take.
 */
const signalModes: ReadonlySet<string> = new Set(['abortAfterMs', 'downloadToFile']);

/**
 * Walks the member path from the client to the method, and checks the method is there.
 *
 * @param client - the built client.
 * @param memberPath - the member names, the method's own name last.
 * @returns the owning resource and the method, or `null` when the SDK lacks either.
 */
function resolveMethod(
  client: object,
  memberPath: readonly string[],
): Pick<IPreparedCall, 'owner' | 'method'> | null {
  let owner: unknown = client;

  for (const segment of memberPath.slice(0, -1)) {
    owner = typeof owner === 'object' && owner !== null ? Reflect.get(owner, segment) : undefined;
  }

  if (typeof owner !== 'object' || owner === null) {
    return null;
  }

  const method: unknown = Reflect.get(owner, memberPath[memberPath.length - 1] ?? '');

  return isSdkMethod(method) ? { owner, method } : null;
}

/**
 * Narrows a member to a callable SDK method.
 *
 * @param member - the member read from a resource.
 * @returns whether it is a function.
 */
function isSdkMethod(member: unknown): member is SdkMethod {
  return typeof member === 'function';
}

/**
 * Lays out a call's leading arguments: the positional values in `positionalArguments` order; then,
 * when the method takes one, every other argument as one params object keyed by wire name. The
 * request options follow them at run time.
 *
 * @param method - the method's name-map entry.
 * @param call - the call.
 * @returns the leading arguments.
 */
function buildLeadingArguments(
  method: IConformanceMethodName,
  call: IScenarioCall,
): Array<JsonValue | undefined> {
  const args = call.args ?? {};
  const positionalValues = method.positionalArguments.map((name) => args[name]);
  const params = Object.fromEntries(
    Object.entries(args).filter(([name]) => !method.positionalArguments.includes(name)),
  );

  return method.hasParamsArgument ? [...positionalValues, params] : positionalValues;
}

/**
 * Checks a call fits its entry's call shape: a WebSocket class only in a `webSocketSession` call, a
 * webhook directive only on a webhook-unwrap method, and request options, or a mode that aborts
 * through a signal, only where the method takes the options argument.
 *
 * @param method - the call's name-map entry.
 * @param call - the call, in any mode but `webSocketSession`.
 * @returns the fault, none when the call fits.
 */
function checkCallShape(method: IConformanceMethodName, call: IScenarioCall): string[] {
  const subject = `target '${call.target}'`;

  if (method.callShape === ConformanceCallShape.webSocket) {
    return [`${subject} is a WebSocket class, which only a webSocketSession call reaches`];
  }

  if (call.webhook !== undefined && method.callShape !== ConformanceCallShape.webhookUnwrap) {
    return [`${subject} is not a webhook-unwrap method, so it takes no webhook directive`];
  }

  return method.hasRequestOptionsArgument ? [] : checkWithoutRequestOptions(subject, call);
}

/**
 * Checks a call to a method without the request options argument asks for nothing that would travel
 * there: no request options, and no mode that aborts through a signal, which would otherwise be lost
 * without a word.
 *
 * @param subject - the target, as the fault names it.
 * @param call - the call.
 * @returns the fault, none when the call fits.
 */
function checkWithoutRequestOptions(subject: string, call: IScenarioCall): string[] {
  if (Object.keys(call.requestOptions ?? {}).length > 0) {
    return [`${subject} takes no request options`];
  }

  if (signalModes.has(call.mode)) {
    return [`${subject} takes no request options, so it cannot be aborted`];
  }

  return [];
}

/**
 * The client's verb helpers, which a target names when the name map has no method of that name: an
 * undocumented call (F18 contract 3). They mirror the generated client's HTTP helpers, written here
 * because the driver ships on its own and cannot import the generator's list.
 */
const verbHelperNames: readonly string[] = ['get', 'post', 'put', 'patch', 'delete'];

/**
 * Resolves a verb target to the client's helper of that name, called as `post(path, { body, query,
 * ...options })` from the call's `args` `{path, body, query}`. A `body` or `query` the args leave
 * out is not passed.
 *
 * @param client - the built client.
 * @param call - the call, whose target is a verb.
 * @returns the helper, `[path]` and, as its `requestOptions`, the `body` and `query` options; or
 *   the fault that stops it.
 */
function resolveVerbHelper(client: object, call: IScenarioCall): ResolvedTarget | string[] {
  const { path, body, query } = call.args ?? {};

  if (typeof path !== 'string') {
    return [`target '${call.target}' needs a text args.path`];
  }

  const resolved = resolveMethod(client, [call.target]);

  if (resolved === null) {
    return [`the SDK has no method ${call.target} for target '${call.target}'`];
  }

  return {
    ...resolved,
    leadingArguments: [path],
    hasParamsArgument: false,
    requestOptions: {
      ...(body === undefined ? {} : { body }),
      ...(query === undefined ? {} : { query }),
    },
    hasRequestOptionsArgument: true,
  };
}

/**
 * Resolves a call's target: the name map's method, once the call fits its call shape, or else a verb
 * helper.
 *
 * @param client - the built client.
 * @param method - the call's name-map entry, or `undefined` for a verb target.
 * @param call - the call.
 * @returns the method, its leading arguments and, as its `requestOptions`, the options the target
 *   itself adds (none for a name-map method); or the faults.
 */
function resolveTarget(
  client: object,
  method: IConformanceMethodName | undefined,
  call: IScenarioCall,
): ResolvedTarget | string[] {
  if (method === undefined) {
    return resolveVerbHelper(client, call);
  }

  const shapeFaults = checkCallShape(method, call);

  if (shapeFaults.length > 0) {
    return shapeFaults;
  }

  const resolved = resolveMethod(client, method.memberPath);

  if (resolved === null) {
    return [`the SDK has no method ${method.memberPath.join('.')} for target '${call.target}'`];
  }

  return {
    ...resolved,
    leadingArguments: buildLeadingArguments(method, call),
    hasParamsArgument: method.hasParamsArgument,
    requestOptions: {},
    hasRequestOptionsArgument: method.hasRequestOptionsArgument,
  };
}

/**
 * Resolves one call against the client: its target, its method, its request options and its mode.
 *
 * @param client - the built client.
 * @param method - the call's name-map entry, or `undefined` for a verb target.
 * @param call - the call.
 * @param context - the SDK's `toFile`, the request option names, the run's folder, the module
 *   importer and the clock.
 * @returns the call ready to run, or the faults that stop it running.
 */
function prepareCall(
  client: object,
  method: IConformanceMethodName | undefined,
  call: IScenarioCall,
  context: ICallContext,
): IPreparedCall | string[] {
  const target = resolveTarget(client, method, call);

  if (Array.isArray(target)) {
    return target;
  }

  const requestOptions = mapOptionNames(call.requestOptions ?? {}, context.requestOptionNames);

  if (requestOptions.unknownNames.length > 0) {
    return requestOptions.unknownNames.map((name) => `unknown request option '${name}'`);
  }

  const faults = [...checkMode(call), ...checkFileArguments(call, context.toFile)];

  if (faults.length > 0) {
    return faults;
  }

  return {
    ...target,
    requestOptions: { ...target.requestOptions, ...requestOptions.options },
    call,
    context,
  };
}

/**
 * Checks a call's mode is one this driver runs and that the mode's number is there.
 *
 * @param call - the call.
 * @returns the faults, none when the call can run.
 */
function checkMode(call: IScenarioCall): string[] {
  if (!modeRunners.has(call.mode)) {
    return [`mode '${call.mode}' is not available in this driver`];
  }

  if (call.mode === 'abortAfterMs' && call.abortAfterMs === undefined) {
    return ['mode abortAfterMs needs abortAfterMs'];
  }

  if (call.mode === 'concurrent' && call.concurrency === undefined) {
    return ['mode concurrent needs concurrency'];
  }

  return [];
}

/**
 * Runs a prepared call in its mode.
 *
 * @param prepared - the call.
 * @returns how it ended, and the fault when the SDK lacks what the mode needs.
 */
function runPreparedCall(prepared: IPreparedCall): Promise<IModeRun> {
  const runMode = modeRunners.get(prepared.call.mode);

  // `checkMode` has already refused a mode with no runner; this only satisfies the optional type.
  return runMode === undefined ? Promise.resolve({ outcome: {} }) : runMode(prepared);
}

/**
 * Prepares and runs one call: a target the name map lacks as the outcome `missing`, unless it is a
 * verb, which calls the client's helper of that name; a `webSocketSession` call through its own path, which reaches a class rather than a method, and every
 * other call, its webhook directive signed first, through its mode's runner.
 *
 * @param client - the built client.
 * @param nameMap - the SDK's name map.
 * @param call - the call.
 * @param context - the SDK's `toFile`, the request option names, the run's folder, the module
 *   importer and the clock.
 * @returns how the call ended, or the faults that stopped it running.
 */
async function runCall(
  client: object,
  nameMap: IConformanceNameMap,
  call: IScenarioCall,
  context: ICallContext,
): Promise<IModeRun | string[]> {
  const method = nameMap.methods.find((candidate) => candidate.neutral === call.target);
  if (method === undefined && !verbHelperNames.includes(call.target)) {
    return { outcome: { missing: true } };
  }
  if (method !== undefined && call.mode === 'webSocketSession') {
    const session = prepareWebSocketSession(client, method, call, context);
    return Array.isArray(session) ? session : runWebSocketSession(session);
  }
  const signedCall = applyWebhookSigning(call, context.now());
  if (typeof signedCall === 'string') {
    return [signedCall];
  }
  const prepared = prepareCall(client, method, signedCall, context);
  return Array.isArray(prepared) ? prepared : runPreparedCall(prepared);
}

/**
 * Runs the calls against a built client, in order. A call with `waitMs` starts that many
 * milliseconds after the previous call settled (harness tasks 10 and 15), so a scenario can let a
 * cached value age between two calls.
 *
 * @param client - the client.
 * @param nameMap - the SDK's name map.
 * @param calls - the calls.
 * @param context - the SDK's `toFile`, the run's folder and the module importer.
 * @returns one outcome per call, and the faults, each naming its call.
 */
async function runEachCall(
  client: object,
  nameMap: IConformanceNameMap,
  calls: readonly IScenarioCall[],
  context: ICallContext,
): Promise<Omit<ICallRunReport, 'logs'>> {
  const report: Omit<ICallRunReport, 'logs'> = { outcomes: [], faults: [] };

  for (const [index, call] of calls.entries()) {
    if (call.waitMs !== undefined) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, call.waitMs);
      });
    }

    const run = await runCall(client, nameMap, call, context);

    if (Array.isArray(run)) {
      report.faults.push(...run.map((fault) => `call ${index}: ${fault}`));
      report.outcomes.push({});
    } else {
      report.outcomes.push(run.outcome);

      if (run.fault !== undefined) {
        report.faults.push(`call ${index}: ${run.fault}`);
      }
    }
  }

  return report;
}

/**
 * Builds the logger the driver gives a client that captures its logs: each line is recorded as its
 * level, then the message and details as `util.format` prints them, to any depth, so a credential in
 * a details object shows in the line (F18 contract 8).
 *
 * @param lines - the list each line is pushed to.
 * @returns the logger.
 */
function createRecordingLogger(lines: string[]): IDriverLogger {
  const recordAt =
    (level: string) =>
    (message: string, ...rest: unknown[]): void => {
      lines.push(`${level} ${formatWithOptions({ depth: null }, message, ...rest)}`);
    };

  return {
    error: recordAt('error'),
    warn: recordAt('warn'),
    info: recordAt('info'),
    debug: recordAt('debug'),
  };
}

/**
 * Makes this runtime browser-like for the rest of the run, as a scenario whose client sets
 * `browserLike` asks (M2c task 117): a `window` holding a `document`, and a `navigator` when the
 * runtime has none (Node 21 and later, Deno and Bun define one). The driver runs one scenario per
 * process, so nothing is restored.
 */
function makeBrowserLike(): void {
  const globals: IBrowserLikeGlobals = globalThis;
  globals.window = { document: {} };
  globals.navigator ??= { userAgent: 'stainlex-conformance' };
}

/**
 * Runs a scenario's calls through the SDK, in order, and reports each one's outcome.
 *
 * @remarks
 * - An unknown client option is a fault: no client is built and no call runs.
 * - A constructor that throws gives every call that error as its outcome (kind `client` for a
 *   `<Client>Error`), and no call runs. This is how a scenario expects a missing required option.
 * - A target the name map lacks that is a verb (`get`, `post`, `put`, `patch`, `delete`) calls the
 *   client's helper of that name with the args `{path, body, query}` (F18 contract 3).
 * - Any other target the name map does not list is the outcome `{ missing: true }`, and that call
 *   does not run (M2b task 66).
 * - A method the SDK lacks, a verb target without a text `path`, an unknown request option, a mode this driver does not run, a `bytes` or
 *   `stream` file argument with no `toFile` on the SDK, or what a mode needs and the SDK lacks
 *   (`withResponse`, a page, a stream, a `Response`) is a fault, and that call does not run. So is a
 *   call that does not fit its entry's call shape (a WebSocket class outside a `webSocketSession`
 *   call, a webhook directive on another method, request options or an `abortAfterMs` or
 *   `downloadToFile` mode on a method that takes no request options), a
 *   webhook signature kind the driver does not know, a `webSocketSession` target with no WebSocket
 *   entry, module or class, a request option a WebSocket class does not take, or a `reconnect` other
 *   than `continue`. Every call that did not run reports `{}`, so the outcomes stay one per call.
 * - A webhook directive is signed at the environment's clock, and the signed body and headers are
 *   the call's `body` and `headers` arguments.
 * - A call that throws or rejects is an outcome, never a fault.
 * - With `captureLogs`, the client is built with a recording `logger` beside its options, and the
 *   lines it logs, the constructor's included, are the report's `logs`.
 * - With `browserLike`, the runtime is made browser-like before the client is built, so a browser
 *   guard throws there, and stays so for every call (M2c task 117).
 *
 * @param sdk - the SDK's entry module.
 * @param nameMap - the SDK's name map.
 * @param input - the scenario's client options and calls, by neutral name.
 * @param environment - `runs/<key>/`, the folder of the input file, where `downloadToFile` writes, and
 *   the importer that reaches an SDK module by its path.
 * @returns the outcomes, faults and log lines.
 */
export function runCalls(
  sdk: ISdkModule,
  nameMap: IConformanceNameMap,
  input: IDriverInput,
  environment: IRunEnvironment,
): Promise<ICallRunReport> {
  const clientOptions = mapOptionNames(input.clientOptions, nameMap.clientOptions);
  const logs: string[] = [];

  if (clientOptions.unknownNames.length > 0) {
    return Promise.resolve({
      outcomes: input.calls.map(() => ({})),
      faults: clientOptions.unknownNames.map((name) => `unknown client option '${name}'`),
      logs,
    });
  }

  // Built without an optional `logger` key, so it compiles without `exactOptionalPropertyTypes` too.
  const sdkOptions: SdkClientOptions = { ...clientOptions.options };
  if (input.captureLogs === true) {
    sdkOptions['logger'] = createRecordingLogger(logs);
  }
  if (input.browserLike === true) {
    makeBrowserLike();
  }
  let client: object;

  // The client is built once, as `new (default export)(options)`.
  try {
    client = new sdk.default(sdkOptions);
  } catch (caught) {
    const outcome: IDriverCallOutcome = { error: toDriverError(caught) };

    return Promise.resolve({ outcomes: input.calls.map(() => outcome), faults: [], logs });
  }

  return runEachCall(client, nameMap, input.calls, {
    ...environment,
    toFile: sdk.toFile,
    requestOptionNames: nameMap.requestOptions,
  }).then((report) => ({ ...report, logs }));
}
