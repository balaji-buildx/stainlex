import { formatWithOptions } from 'node:util';

import {
  runAbortAfterMsMode,
  runAwaitMode,
  runConcurrentMode,
  runIterateAllMode,
  runPagesMode,
  runWithResponseMode,
} from './call-modes';
import { toDriverError } from './error-kind';
import type { ICallRunReport } from './interfaces/i-call-run-report';
import type { IConformanceMethodName } from './interfaces/i-conformance-method-name';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IConformanceNamePair } from './interfaces/i-conformance-name-pair';
import type { IDriverCallOutcome } from './interfaces/i-driver-call-outcome';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { IDriverLogger } from './interfaces/i-driver-logger';
import type { IJsonObject, JsonValue } from './interfaces/i-json-value';
import type { IMappedOptions } from './interfaces/i-mapped-options';
import type { IModeRun } from './interfaces/i-mode-run';
import type { IPreparedCall } from './interfaces/i-prepared-call';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { SdkMethod } from './interfaces/i-sdk-method';
import type { ISdkModule, SdkClientOptions } from './interfaces/i-sdk-module';

/** The modes this driver runs: the text of the harness's `CallMode`. */
const callModes: readonly string[] = [
  'await',
  'iterateAll',
  'pages',
  'abortAfterMs',
  'concurrent',
  'withResponse',
];

/**
 * Renames options from neutral names to the SDK's through the name map's pairs.
 *
 * @param values - the options by neutral name.
 * @param pairs - the name pairs.
 * @returns the options by SDK name, and the neutral names with no pair.
 */
function mapOptionNames(
  values: IJsonObject,
  pairs: readonly IConformanceNamePair[],
): IMappedOptions {
  const options: Record<string, JsonValue> = {};
  const unknownNames: string[] = [];

  for (const [name, value] of Object.entries(values)) {
    const pair = pairs.find((candidate) => candidate.neutral === name);

    if (pair === undefined) {
      unknownNames.push(name);
    } else {
      options[pair.target] = value;
    }
  }

  return { options, unknownNames };
}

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
function resolveVerbHelper(
  client: object,
  call: IScenarioCall,
): Omit<IPreparedCall, 'call'> | string[] {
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
    requestOptions: {
      ...(body === undefined ? {} : { body }),
      ...(query === undefined ? {} : { query }),
    },
  };
}

/**
 * Resolves a call's target: the name map's method of that name first, else a verb helper.
 *
 * @param client - the built client.
 * @param nameMap - the SDK's name map.
 * @param call - the call.
 * @returns the method, its leading arguments and, as its `requestOptions`, the options the target
 *   itself adds (none for a name-map method); or the faults.
 */
function resolveTarget(
  client: object,
  nameMap: IConformanceNameMap,
  call: IScenarioCall,
): Omit<IPreparedCall, 'call'> | string[] {
  const method = nameMap.methods.find((candidate) => candidate.neutral === call.target);

  if (method === undefined) {
    return verbHelperNames.includes(call.target)
      ? resolveVerbHelper(client, call)
      : [`unknown target '${call.target}'`];
  }

  const resolved = resolveMethod(client, method.memberPath);

  if (resolved === null) {
    return [`the SDK has no method ${method.memberPath.join('.')} for target '${call.target}'`];
  }

  return { ...resolved, leadingArguments: buildLeadingArguments(method, call), requestOptions: {} };
}

/**
 * Resolves one call against the client: its target, its method, its request options and its mode.
 *
 * @param client - the built client.
 * @param nameMap - the SDK's name map.
 * @param call - the call.
 * @returns the call ready to run, or the faults that stop it running.
 */
function prepareCall(
  client: object,
  nameMap: IConformanceNameMap,
  call: IScenarioCall,
): IPreparedCall | string[] {
  const target = resolveTarget(client, nameMap, call);

  if (Array.isArray(target)) {
    return target;
  }

  const requestOptions = mapOptionNames(call.requestOptions ?? {}, nameMap.requestOptions);

  if (requestOptions.unknownNames.length > 0) {
    return requestOptions.unknownNames.map((name) => `unknown request option '${name}'`);
  }

  const faults = checkMode(call);

  if (faults.length > 0) {
    return faults;
  }

  return {
    ...target,
    requestOptions: { ...target.requestOptions, ...requestOptions.options },
    call,
  };
}

/**
 * Checks a call's mode is one this driver runs and that the mode's number is there.
 *
 * @param call - the call.
 * @returns the faults, none when the call can run.
 */
function checkMode(call: IScenarioCall): string[] {
  if (!callModes.includes(call.mode)) {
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
async function runPreparedCall(prepared: IPreparedCall): Promise<IModeRun> {
  const { mode, abortAfterMs = 0, concurrency = 0 } = prepared.call;

  switch (mode) {
    case 'iterateAll':
      return runIterateAllMode(prepared);
    case 'pages':
      return runPagesMode(prepared);
    case 'withResponse':
      return runWithResponseMode(prepared);
    case 'abortAfterMs':
      return { outcome: await runAbortAfterMsMode(prepared, abortAfterMs) };
    case 'concurrent':
      return { outcome: await runConcurrentMode(prepared, concurrency) };
    default:
      return { outcome: await runAwaitMode(prepared) };
  }
}

/**
 * Runs the calls against a built client, in order. A call with `waitMs` starts that many
 * milliseconds after the previous call settled (harness tasks 10 and 15), so a scenario can let a
 * cached value age between two calls.
 *
 * @param client - the client.
 * @param nameMap - the SDK's name map.
 * @param calls - the calls.
 * @param logs - the lines the client's logger records into, while the calls run.
 * @returns one outcome per call, the faults, each naming its call, and the log lines.
 */
async function runEachCall(
  client: object,
  nameMap: IConformanceNameMap,
  calls: readonly IScenarioCall[],
  logs: string[],
): Promise<ICallRunReport> {
  const report: ICallRunReport = { outcomes: [], faults: [], logs };

  for (const [index, call] of calls.entries()) {
    if (call.waitMs !== undefined) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, call.waitMs);
      });
    }

    const prepared = prepareCall(client, nameMap, call);

    if (Array.isArray(prepared)) {
      report.faults.push(...prepared.map((fault) => `call ${index}: ${fault}`));
      report.outcomes.push({});
    } else {
      const run = await runPreparedCall(prepared);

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
 * Runs a scenario's calls through the SDK, in order, and reports each one's outcome.
 *
 * @remarks
 * - An unknown client option is a fault: no client is built and no call runs.
 * - A constructor that throws gives every call that error as its outcome (kind `client` for a
 *   `<Client>Error`), and no call runs. This is how a scenario expects a missing required option.
 * - A target the name map lacks that is a verb (`get`, `post`, `put`, `patch`, `delete`) calls the
 *   client's helper of that name with the args `{path, body, query}` (F18 contract 3).
 * - An unknown target, a method the SDK lacks, a verb target without a text `path`, an unknown
 *   request option, a mode this driver does not run, or what a mode needs and the SDK lacks
 *   (`withResponse`, a page) is a fault, and that call does not run. Every call that did not run
 *   reports `{}`, so the outcomes stay one per call.
 * - A call that throws or rejects is an outcome, never a fault.
 * - With `captureLogs`, the client is built with a recording `logger` beside its options, and the
 *   lines it logs, the constructor's included, are the report's `logs`.
 *
 * @param sdk - the SDK's entry module.
 * @param nameMap - the SDK's name map.
 * @param input - the scenario's client options and calls, by neutral name.
 * @returns the outcomes, faults and log lines.
 */
export function runCalls(
  sdk: ISdkModule,
  nameMap: IConformanceNameMap,
  input: IDriverInput,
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
  let client: object;

  // The client is built once, as `new (default export)(options)`.
  try {
    client = new sdk.default(sdkOptions);
  } catch (caught) {
    const outcome: IDriverCallOutcome = { error: toDriverError(caught) };

    return Promise.resolve({ outcomes: input.calls.map(() => outcome), faults: [], logs });
  }

  return runEachCall(client, nameMap, input.calls, logs);
}
