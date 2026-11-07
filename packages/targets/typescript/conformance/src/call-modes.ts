import { createHash } from 'node:crypto';
import { createWriteStream, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

import { toDriverError } from './error-kind';
import { openLeadingArguments } from './file-arguments';
import type { IDriverCallOutcome } from './interfaces/i-driver-call-outcome';
import type { JsonValue } from './interfaces/i-json-value';
import type { AbortSignalStarter, IMethodInvocation } from './interfaces/i-method-invocation';
import type { IModeRun } from './interfaces/i-mode-run';
import type { IPreparedCall } from './interfaces/i-prepared-call';
import type { ISdkPage } from './interfaces/i-sdk-page';
import type { ISdkResponsePromise } from './interfaces/i-sdk-response-promise';

/** The file `downloadToFile` writes, in the run's folder. */
const downloadFileName = 'download.bin';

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
 * `signal` of an `abortAfterMs` or `downloadToFile` call) when the method takes them. A method that
 * takes none (a webhook-unwrap method) never reaches a signal mode: the call runner refuses that
 * combination as a fault.
 *
 * @remarks
 * Each invocation gets its own copies of the arguments and options, so an SDK that changes what it is
 * given cannot leak that change into another run of a `concurrent` call, and its own opened file
 * arguments, because a stream can be read only once.
 *
 * @param prepared - the call.
 * @param startSignal - gives the abort signal, when the call has one; called after the file arguments
 *   are open.
 * @returns what the SDK method returned, not awaited, in a box.
 */
async function invokeMethod(
  prepared: IPreparedCall,
  startSignal?: AbortSignalStarter,
): Promise<IMethodInvocation> {
  const leadingArguments = await openLeadingArguments(prepared);
  const requestOptions = structuredClone(prepared.requestOptions);
  const options =
    startSignal === undefined ? requestOptions : { ...requestOptions, signal: startSignal() };

  const args = prepared.hasRequestOptionsArgument
    ? [...leadingArguments, options]
    : leadingArguments;

  return { returned: prepared.method.apply(prepared.owner, args) };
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
 * @param startSignal - gives the abort signal of an `abortAfterMs` call, once its files are open.
 * @returns the result, `JSON.parse(JSON.stringify(value ?? null))`, or the classified error.
 */
export async function runAwaitMode(
  prepared: IPreparedCall,
  startSignal?: AbortSignalStarter,
): Promise<IDriverCallOutcome> {
  try {
    const { returned } = await invokeMethod(prepared, startSignal);

    return { result: toJson(await returned) };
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
    const { returned } = await invokeMethod(prepared);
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
    let current: unknown = await (await invokeMethod(prepared)).returned;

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
 * @remarks
 * The delay starts once the file arguments are open, just before the method runs, so the time spent
 * reading a file or draining it into `toFile` never counts against it.
 *
 * @param prepared - the call; `checkMode` has made sure it has `abortAfterMs`.
 * @returns the outcome; an aborted call is the `abort` error.
 */
export async function runAbortAfterMsMode(prepared: IPreparedCall): Promise<IDriverCallOutcome> {
  // The default only satisfies the optional type; `checkMode` has already refused a call without it.
  const { abortAfterMs = 0 } = prepared.call;
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const startSignal = (): AbortSignal => {
    timer = setTimeout(() => {
      controller.abort();
    }, abortAfterMs);
    return controller.signal;
  };

  try {
    return await runAwaitMode(prepared, startSignal);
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
    const { returned } = await invokeMethod(prepared);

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
    const source: unknown = await (await invokeMethod(prepared)).returned;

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

/**
 * Yields a body's chunks up to a byte count, then leaves the loop, which cancels the body.
 *
 * @param body - the response body.
 * @param readBytes - how many bytes to pass on; all of them when absent.
 * @yields the chunks, the last one cut at `readBytes`.
 */
async function* takeBytes(
  body: AsyncIterable<Uint8Array>,
  readBytes = Number.POSITIVE_INFINITY,
): AsyncGenerator<Uint8Array> {
  let remaining = readBytes;

  for await (const chunk of body) {
    if (chunk.byteLength >= remaining) {
      yield chunk.subarray(0, remaining);
      return;
    }
    remaining -= chunk.byteLength;
    yield chunk;
  }
}

/**
 * Runs a prepared call in `downloadToFile` mode: awaits the call, a `Response`, and pipes its body to
 * `runs/<key>/download.bin` with `stream.pipeline`.
 *
 * @remarks
 * With `readBytes`, the pipe stops after that many bytes, which cancels the body, and the call's
 * signal is then aborted, as a caller that stops a download early would. The result is measured from
 * the file on disk, so it reports what was really written.
 *
 * @param prepared - the call.
 * @returns `{ bytesWritten, sha256 }` of the file, the classified error, or a fault when the call did
 *   not resolve to a `Response` with a body.
 */
export async function runDownloadToFileMode(prepared: IPreparedCall): Promise<IModeRun> {
  const { readBytes } = prepared.call;
  const controller = new AbortController();

  try {
    const response: unknown = await (
      await invokeMethod(prepared, () => controller.signal)
    ).returned;

    if (!(response instanceof Response) || response.body === null) {
      return { outcome: {}, fault: 'the call did not return a Response with a body' };
    }

    const downloadPath = join(prepared.context.runDirectory, downloadFileName);

    await pipeline(takeBytes(response.body, readBytes), createWriteStream(downloadPath));

    if (readBytes !== undefined) {
      controller.abort();
    }

    const written = readFileSync(downloadPath);
    const sha256 = createHash('sha256').update(written).digest('hex');

    return { outcome: { result: { bytesWritten: written.byteLength, sha256 } } };
  } catch (caught) {
    return { outcome: { error: toDriverError(caught) } };
  }
}
