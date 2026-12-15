// The Runscope shim (F48, design §10, task 957). Deno runs it once per script, with no read, write, run, env, ffi
// or sys permission and net only to the check's hosts. It reads one JSON request on stdin, runs the script with
// Runscope's globals, and writes one JSON result on stdout; nothing else reaches stdout, because `console.*` and
// `log` go into the result's log lines. The member names are UNCONFIRMED until spike 902 (design §10).

import chai from 'npm:chai@4.3.8';
import CryptoJS from 'npm:crypto-js@4.2.0';
import moment from 'npm:moment@2.29.4';
import underscore from 'npm:underscore@1.13.6';

/** The request as `DenoScriptSandbox` sends it: `IScriptRequestView`, in stainlex's camelCase. */
interface IShimRequestView {
  body: string;
  form: Record<string, string[]>;
  headers: Record<string, string[]>;
  host: string;
  method: string;
  params: Record<string, string[]>;
  path: string;
  scheme: string;
  sizeBytes: number;
  url: string;
}

/** The response as `DenoScriptSandbox` sends it: `IScriptResponseView`. */
interface IShimResponseView {
  body: string;
  headers: Record<string, string[]>;
  reason: string;
  responseTimeMs: number;
  sizeBytes: number;
  status: number;
}

/** What the script sees: `IScriptContext`. */
interface IShimContext {
  request: IShimRequestView;
  response: IShimResponseView | null;
  variables: Record<string, string>;
}

/** The one JSON document on stdin. */
interface IShimInput {
  source: string;
  context: IShimContext;
  /** The script's own limit in milliseconds, which starts when the shim does, after Deno's start-up. */
  timeoutMs: number;
}

/** One assertion the script made: `IMonitorAssertionResult`. */
interface IShimAssertion {
  description: string;
  /** `MonitorStepStatus`: `passed` or `failed`. */
  status: string;
  expected: string;
  actual: string;
}

/** The one JSON document on stdout: `IScriptShimResult`. */
interface IShimResult {
  variables: Record<string, string>;
  assertions: IShimAssertion[];
  logLines: string[];
  error: string | null;
}

/** Runscope's `variables` global. */
interface IShimVariables {
  get(name: string): string | undefined;
  set(name: string, value: unknown): void;
}

/** The `console` the script sees: every method appends a log line. */
interface IShimConsole {
  log(...values: unknown[]): void;
  info(...values: unknown[]): void;
  warn(...values: unknown[]): void;
  error(...values: unknown[]): void;
  debug(...values: unknown[]): void;
}

/**
 * The constructor of async functions. The script's body is compiled with it, so a script may `await` and a promise it
 * returns is awaited; it is the `Function` constructor's async sibling, and compiling the script is the shim's purpose.
 */
const AsyncFunction = (async (): Promise<void> => {
  await Promise.resolve();
}).constructor as FunctionConstructor;

/**
 * CryptoJS as Runscope's sandbox exposed it: crypto-js 4.2.0, whose `PBKDF2` fills each option a script leaves out
 * with crypto-js 3.1.2's default (128-bit key, 1 iteration, SHA-1), the release Runscope shipped (raw 11).
 *
 * @remarks
 * 4.2.0 raised those defaults (SHA-256, 250 000 iterations; CVE-2023-46233), so an imported Runscope script calling
 * `CryptoJS.PBKDF2(password, salt)` would otherwise derive a different key. An option the script sets is passed
 * through unchanged. Everything else, random generation included, is 4.2.0's own.
 */
const runscopeCryptoJS: ICryptoJs = {
  ...CryptoJS,
  PBKDF2: (password, salt, options) =>
    CryptoJS.PBKDF2(password, salt, {
      keySize: 128 / 32,
      iterations: 1,
      hasher: CryptoJS.algo.SHA1,
      ...options,
    }),
};

/** The longest `expected` or `actual` text kept (appendix C.2). */
const maxValueChars = 200;

const result: IShimResult = { variables: {}, assertions: [], logLines: [], error: null };

/**
 * Renders one logged value as text: a string as it is, anything else as JSON, else `String`.
 *
 * @param value - what the script logged.
 * @returns its text.
 */
function formatValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    // A cycle or a BigInt has no JSON text; its tag (`[object Object]`) is all that is printed.
    return Object.prototype.toString.call(value);
  }
}

/**
 * Renders an assertion's expected or actual value, cut to {@link maxValueChars}.
 *
 * @param value - the value Chai recorded, or `undefined`.
 * @returns its JSON text, or `''` when Chai recorded none.
 */
function formatAssertionValue(value: unknown): string {
  return value === undefined ? '' : formatValue(value).slice(0, maxValueChars);
}

/**
 * Appends one log line, the values joined by a space.
 *
 * @param values - what the script logged.
 */
function log(...values: unknown[]): void {
  result.logLines.push(values.map(formatValue).join(' '));
}

/**
 * Records a failed assertion from Chai's error.
 *
 * @param label - `assert.<name>`, or `chai` for an `expect` or `should` chain.
 * @param error - Chai's assertion error.
 */
function recordFailure(label: string, error: IChaiAssertionError): void {
  result.assertions.push({
    description: `${label}: ${error.message}`,
    status: 'failed',
    expected: formatAssertionValue(error.expected),
    actual: formatAssertionValue(error.actual),
  });
}

/**
 * Wraps one of Chai's assert functions so a failure is recorded and the script goes on, one assertion at a time.
 *
 * @param label - `assert` or `assert.<name>`.
 * @param assertion - Chai's function.
 * @returns the wrapper.
 */
function recordAssertion(
  label: string,
  assertion: (...values: unknown[]) => unknown,
): (...values: unknown[]) => void {
  return (...values: unknown[]): void => {
    try {
      assertion.apply(chai.assert, values);
      result.assertions.push({ description: label, status: 'passed', expected: '', actual: '' });
    } catch (error) {
      if (!(error instanceof chai.AssertionError)) {
        throw error;
      }
      recordFailure(label, error);
    }
  };
}

/**
 * Builds the script's `assert`: Chai's, with every function wrapped by {@link recordAssertion}.
 *
 * @returns the wrapped `assert`.
 */
function createAssert(): Record<string, unknown> {
  const assert: Record<string, unknown> = {};
  for (const [name, member] of Object.entries(chai.assert)) {
    if (typeof member === 'function') {
      assert[name] = recordAssertion(`assert.${name}`, member as (...values: unknown[]) => unknown);
    }
  }
  return Object.assign(recordAssertion('assert', chai.assert), assert);
}

/**
 * Builds Runscope's `request` from the camelCase view.
 *
 * @param view - the request.
 * @returns it under Runscope's names (`size_bytes`).
 */
function toRunscopeRequest(view: IShimRequestView): Record<string, unknown> {
  const { sizeBytes, ...members } = view;
  return { ...members, size_bytes: sizeBytes };
}

/**
 * Builds Runscope's `response` from the camelCase view.
 *
 * @param view - the response, or `null` in a before script.
 * @returns it under Runscope's names (`response_time_ms`, `size_bytes`), or `null`.
 */
function toRunscopeResponse(view: IShimResponseView | null): Record<string, unknown> | null {
  if (view === null) {
    return null;
  }
  const { responseTimeMs, sizeBytes, ...members } = view;
  return { ...members, response_time_ms: responseTimeMs, size_bytes: sizeBytes };
}

/**
 * Builds Runscope's `variables` over the result's variables.
 *
 * @returns `get` and `set`; a set value is kept as text.
 */
function createVariables(): IShimVariables {
  return {
    get: (name: string): string | undefined => result.variables[name],
    set: (name: string, value: unknown): void => {
      result.variables[name] = formatValue(value);
    },
  };
}

/**
 * Runs the script with Runscope's globals, as the body of an async function, and awaits it for at most the input's
 * `timeoutMs`. A script that never yields (an endless loop) cannot be cut here; the process's timeout kills it.
 *
 * @param input - the script and its context.
 */
async function runScript(input: IShimInput): Promise<void> {
  const console: IShimConsole = { log, info: log, warn: log, error: log, debug: log };
  const globals: Record<string, unknown> = {
    request: toRunscopeRequest(input.context.request),
    response: toRunscopeResponse(input.context.response),
    variables: createVariables(),
    assert: createAssert(),
    log,
    console,
    _: underscore,
    moment,
    CryptoJS: runscopeCryptoJS,
    chai,
  };
  const script = new AsyncFunction(...Object.keys(globals), input.source) as (
    ...values: unknown[]
  ) => Promise<unknown>;
  let timer: number | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => {
      resolve(true);
    }, input.timeoutMs);
  });
  try {
    const isTimedOut = await Promise.race([
      script(...Object.values(globals)).then(() => false),
      timeout,
    ]);
    if (isTimedOut) {
      result.error = `the script ran past ${String(input.timeoutMs)} ms`;
    }
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Records why the script stopped: a Chai error from `expect` or `should` as a failed assertion, anything else as the
 * script's error.
 *
 * @param error - what the script threw.
 */
function recordThrow(error: unknown): void {
  if (error instanceof chai.AssertionError) {
    recordFailure('chai', error);
    return;
  }
  const text = error instanceof Error ? `${error.name}: ${error.message}` : formatValue(error);
  result.error = text.split('\n')[0] ?? '';
}

const input = JSON.parse(await new Response(Deno.stdin.readable).text()) as IShimInput;
result.variables = { ...input.context.variables };
try {
  await runScript(input);
} catch (error) {
  recordThrow(error);
}
await new Blob([JSON.stringify(result)]).stream().pipeTo(Deno.stdout.writable);
Deno.exit(0);
