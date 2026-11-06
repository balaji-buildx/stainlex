import { toDriverError } from './error-kind';
import type { IDriverCallOutcome } from './interfaces/i-driver-call-outcome';
import type { JsonValue } from './interfaces/i-json-value';
import type { IModeRun } from './interfaces/i-mode-run';
import type { IPreparedCall } from './interfaces/i-prepared-call';
import type { ISdkPage } from './interfaces/i-sdk-page';
import type { ISdkResponsePromise } from './interfaces/i-sdk-response-promise';

/**
 * Round-trips a value through JSON, as the report carries it.
 *
 * @param value - what the SDK returned.
 * @returns `JSON.parse(JSON.stringify(value ?? null))`.
 */
function toJson(value: unknown): JsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as JsonValue;
}

/**
 * Starts the method: the positional values, the params object, then the request options (with the
 * `signal` of an `abortAfterMs` call).
 *
 * @remarks
 * Each invocation gets its own copies of the arguments and options, so an SDK that changes what it is
 * given cannot leak that change into another run of a `concurrent` call.
 *
 * @param prepared - the call.
 * @param signal - the abort signal, when the call has one.
 * @returns what the SDK method returned, not awaited.
 */
function invokeMethod(prepared: IPreparedCall, signal?: AbortSignal): unknown {
  const requestOptions = structuredClone(prepared.requestOptions);
  const options = signal === undefined ? requestOptions : { ...requestOptions, signal };

  return prepared.method.apply(prepared.owner, [
    ...structuredClone(prepared.leadingArguments),
    options,
  ]);
}

/**
 * Narrows a value to a page.
 *
 * @param value - what the SDK returned.
 * @returns whether it has the page methods.
 */
function isSdkPage(value: unknown): value is ISdkPage {
  return (
    typeof value === 'object' &&
    value !== null &&
    ['getPaginatedItems', 'hasNextPage', 'getNextPage'].every(
      (name) => typeof Reflect.get(value, name) === 'function',
    )
  );
}

/**
 * Narrows a value to an async iterable.
 *
 * @param value - what the SDK returned.
 * @returns whether `for await` can read it.
 */
function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, Symbol.asyncIterator) === 'function'
  );
}

/**
 * Narrows a value to a call's promise that offers `withResponse`.
 *
 * @param value - what the SDK returned.
 * @returns whether it has `withResponse`.
 */
function hasWithResponse(value: unknown): value is ISdkResponsePromise {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'withResponse') === 'function'
  );
}

/**
 * Runs a prepared call in `await` mode.
 *
 * @param prepared - the call.
 * @param signal - the abort signal, for an `abortAfterMs` call.
 * @returns the result, `JSON.parse(JSON.stringify(value ?? null))`, or the classified error.
 */
export async function runAwaitMode(
  prepared: IPreparedCall,
  signal?: AbortSignal,
): Promise<IDriverCallOutcome> {
  try {
    return { result: toJson(await invokeMethod(prepared, signal)) };
  } catch (caught) {
    return { error: toDriverError(caught) };
  }
}

/**
 * Runs a prepared call in `iterateAll` mode: collects the items of a `for await` loop over what the
 * method returns (awaited first when the return value is not itself iterable).
 *
 * @param prepared - the call.
 * @returns the item array, the classified error, or a fault when nothing iterable comes back.
 */
export async function runIterateAllMode(prepared: IPreparedCall): Promise<IModeRun> {
  try {
    const returned = invokeMethod(prepared);
    const source = isAsyncIterable(returned) ? returned : await returned;

    if (!isAsyncIterable(source)) {
      return { outcome: {}, fault: 'the call did not return something to iterate' };
    }

    const items: unknown[] = [];

    for await (const item of source) {
      items.push(item);
    }

    return { outcome: { result: toJson(items) } };
  } catch (caught) {
    return { outcome: { error: toDriverError(caught) } };
  }
}

/**
 * Runs a prepared call in `pages` mode: starts from `await call`, pushes each page's
 * `getPaginatedItems()`, and continues through `getNextPage()` while `hasNextPage()` holds.
 *
 * @param prepared - the call.
 * @returns one item array per page, the classified error, or a fault when a page is not a page.
 */
export async function runPagesMode(prepared: IPreparedCall): Promise<IModeRun> {
  try {
    const pages: unknown[] = [];
    let current: unknown = await invokeMethod(prepared);

    while (isSdkPage(current)) {
      pages.push(current.getPaginatedItems());
      current = current.hasNextPage() ? await current.getNextPage() : null;
    }

    return current === null
      ? { outcome: { result: toJson(pages) } }
      : { outcome: {}, fault: 'the call did not return a page' };
  } catch (caught) {
    return { outcome: { error: toDriverError(caught) } };
  }
}

/**
 * Runs a prepared call in `abortAfterMs` mode: passes the `signal` of an `AbortController` that aborts
 * after the call's `abortAfterMs` delay.
 *
 * @param prepared - the call; `checkMode` has made sure it has `abortAfterMs`.
 * @returns the outcome; an aborted call is the `abort` error.
 */
export async function runAbortAfterMsMode(prepared: IPreparedCall): Promise<IDriverCallOutcome> {
  // The default only satisfies the optional type; `checkMode` has already refused a call without it.
  const { abortAfterMs = 0 } = prepared.call;
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, abortAfterMs);

  try {
    return await runAwaitMode(prepared, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs a prepared call in `concurrent` mode: starts every invocation before awaiting any.
 *
 * @param prepared - the call; `checkMode` has made sure it has `concurrency`, the invocation count.
 * @returns the outcome whose `runs` hold each invocation's outcome, in start order.
 */
export async function runConcurrentMode(prepared: IPreparedCall): Promise<IDriverCallOutcome> {
  // The default only satisfies the optional type; `checkMode` has already refused a call without it.
  const { concurrency = 0 } = prepared.call;
  const started = Array.from({ length: concurrency }, () => runAwaitMode(prepared));

  return { runs: await Promise.all(started) };
}

/**
 * Runs a prepared call in `withResponse` mode: `const { data, response } = await call.withResponse()`.
 *
 * @param prepared - the call.
 * @returns the data and the response's status and lower-cased headers, the classified error, or a
 *   fault when the SDK has no `withResponse`.
 */
export async function runWithResponseMode(prepared: IPreparedCall): Promise<IModeRun> {
  try {
    const returned = invokeMethod(prepared);

    if (!hasWithResponse(returned)) {
      // The call is already in flight: settle it quietly, so a rejection cannot end the driver.
      void Promise.resolve(returned).catch(() => undefined);
      return { outcome: {}, fault: 'withResponse is not available on this SDK' };
    }

    const { data, response } = await returned.withResponse();
    const headers: Record<string, string> = {};

    response.headers.forEach((value, name) => {
      headers[name.toLowerCase()] = value;
    });

    return { outcome: { result: toJson(data), response: { status: response.status, headers } } };
  } catch (caught) {
    return { outcome: { error: toDriverError(caught) } };
  }
}

/**
 * Runs a prepared call in `consumeStream` mode: awaits the call, then reads what it resolved to with
 * `for await`, collecting each item as JSON.
 *
 * @remarks
 * With `breakAfter`, the loop is left after that many items; `break` calls the iterator's `return()`,
 * which is how the SDK's stream aborts its request (F14 contract 8). An error thrown before or during
 * the loop is the outcome, and the items read before it are dropped.
 *
 * @param prepared - the call.
 * @returns the item array, the classified error, or a fault when the call did not resolve to something
 *   to iterate.
 */
export async function runConsumeStreamMode(prepared: IPreparedCall): Promise<IModeRun> {
  const { breakAfter } = prepared.call;

  try {
    const source: unknown = await invokeMethod(prepared);

    if (!isAsyncIterable(source)) {
      return { outcome: {}, fault: 'the call did not return something to iterate' };
    }

    const items: JsonValue[] = [];

    for await (const item of source) {
      items.push(toJson(item));

      if (items.length === breakAfter) {
        break;
      }
    }

    return { outcome: { result: items } };
  } catch (caught) {
    return { outcome: { error: toDriverError(caught) } };
  }
}
