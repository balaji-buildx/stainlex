import { APIConnectionError, APIConnectionTimeoutError, APIError, APIUserAbortError } from '../core/error';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * How many times a failed request is retried, and the exponential backoff between attempts.
 */
export type RetryPolicy = {
  /** Retries after the first attempt; `0` means exactly one attempt. */
  maxRetries: number;
  /** The backoff before the first retry, in milliseconds. */
  initialRetryDelayMs: number;
  /** The ceiling on any one backoff, in milliseconds. */
  maxRetryDelayMs: number;
};

export type RetryOptions = RetryPolicy & {
  fetch: Fetch;
  /** The time limit on one attempt, not on the whole call, in milliseconds. */
  timeout: number;
  signal?: AbortSignal | null | undefined;
  /** Waits between attempts. Replaced in tests so they need not wait. */
  sleep?: ((ms: number) => Promise<void>) | undefined;
  /** Returns the jitter factor `U`, uniform in [0, 1). Replaced in tests to make delays exact. */
  random?: (() => number) | undefined;
};

/** The longest server-directed delay (`retry-after-ms` / `retry-after`) that is honoured. */
const maxServerDelayMs = 60 * 1000;

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Whether a failed response is worth retrying: 408, 409, 429 and every 5xx are, unless the server says
 * otherwise with `x-should-retry`.
 */
export const shouldRetry = (response: Response): boolean => {
  const shouldRetryHeader = response.headers.get('x-should-retry');
  if (shouldRetryHeader === 'true') {
    return true;
  }
  if (shouldRetryHeader === 'false') {
    return false;
  }
  return (
    response.status === 408 || response.status === 409 || response.status === 429 || response.status >= 500
  );
};

/**
 * The delay before retry `retryIndex` (0-based).
 *
 * A server-directed delay between 0 and 60 seconds wins, and is not capped by the policy. Otherwise it
 * is `min(initial × 2^retryIndex, max) × (1 − 0.25 × U)`: subtractive jitter of up to 25 percent.
 */
export const calculateRetryDelayMs = (
  retryIndex: number,
  policy: RetryPolicy,
  random: () => number,
  responseHeaders: Headers,
): number => {
  const serverDelayMs = readServerDelayMs(responseHeaders);
  if (serverDelayMs !== undefined && serverDelayMs >= 0 && serverDelayMs <= maxServerDelayMs) {
    return serverDelayMs;
  }
  const backoffMs = Math.min(policy.initialRetryDelayMs * Math.pow(2, retryIndex), policy.maxRetryDelayMs);
  return backoffMs * (1 - 0.25 * random());
};

/**
 * Sends a request, retrying transient failures, and resolves to the first successful response.
 *
 * It rejects with the last attempt's error once the retries are exhausted or the failure is not
 * retryable: a status error built from the response, or a connection, timeout or abort error.
 */
export const fetchWithRetries = async (
  url: string,
  init: RequestInit,
  options: RetryOptions,
): Promise<Response> => {
  const wait = options.sleep ?? sleep;
  const random = options.random ?? Math.random;

  for (let retryIndex = 0; ; retryIndex += 1) {
    const attempt = await attemptFetch(url, init, options);
    if (attempt instanceof Response && attempt.ok) {
      return attempt;
    }
    if (retryIndex >= options.maxRetries || !isRetryable(attempt)) {
      throw attempt instanceof Response ? await toStatusError(attempt, options.signal) : attempt;
    }
    const responseHeaders = attempt instanceof Response ? attempt.headers : new Headers();
    if (attempt instanceof Response) {
      await attempt.body?.cancel().catch(() => undefined);
    }
    await wait(calculateRetryDelayMs(retryIndex, options, random, responseHeaders));
  }
};

const readServerDelayMs = (responseHeaders: Headers): number | undefined => {
  const retryAfterMs = parseFloat(responseHeaders.get('retry-after-ms') ?? '');
  if (!Number.isNaN(retryAfterMs)) {
    return retryAfterMs;
  }
  const retryAfter = responseHeaders.get('retry-after');
  if (retryAfter === null) {
    return undefined;
  }
  const retryAfterSeconds = parseFloat(retryAfter);
  if (!Number.isNaN(retryAfterSeconds)) {
    return retryAfterSeconds * 1000;
  }
  const retryAt = Date.parse(retryAfter);
  return Number.isNaN(retryAt) ? undefined : retryAt - Date.now();
};

/**
 * One attempt, bounded by the timeout and by the caller's signal. A failure to get any response is
 * returned as an error rather than thrown, so the retry loop decides what happens next.
 *
 * The timeout covers the wait for the response headers. The caller's signal stays linked to the
 * attempt once a response arrives, so aborting while its body is still being read cancels the read
 * too; the listener runs at most once and lives no longer than the caller's signal.
 */
const attemptFetch = async (
  url: string,
  init: RequestInit,
  options: RetryOptions,
): Promise<Response | APIError> => {
  // A function rather than a property read, so the first check does not narrow the second: the signal
  // can be aborted while the fetch is in flight.
  const isAbortedByCaller = (): boolean => options.signal?.aborted === true;
  if (isAbortedByCaller()) {
    return new APIUserAbortError();
  }
  const controller = new AbortController();
  const abortAttempt = (): void => {
    controller.abort();
  };
  const timer = setTimeout(abortAttempt, options.timeout);
  options.signal?.addEventListener('abort', abortAttempt, { once: true });

  try {
    return await options.fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    options.signal?.removeEventListener('abort', abortAttempt);
    if (isAbortedByCaller()) {
      return new APIUserAbortError();
    }
    if (controller.signal.aborted) {
      return new APIConnectionTimeoutError();
    }
    return new APIConnectionError({ cause: error instanceof Error ? error : undefined });
  } finally {
    clearTimeout(timer);
  }
};

const isRetryable = (attempt: Response | APIError): boolean => {
  if (attempt instanceof Response) {
    return shouldRetry(attempt);
  }
  return attempt instanceof APIConnectionError;
};

/**
 * Builds the status error for a failed response from its body. An abort while the body is read
 * surfaces as the abort, not as a status error.
 */
const toStatusError = async (
  response: Response,
  signal: AbortSignal | null | undefined,
): Promise<APIError> => {
  let text: string;
  try {
    text = await response.text();
  } catch {
    if (signal?.aborted === true) {
      return new APIUserAbortError();
    }
    text = '';
  }
  const body = parseJSONObject(text);
  const message = body === undefined && text !== '' ? text : undefined;
  return APIError.generate(response.status, body, message, response.headers);
};

const parseJSONObject = (text: string): object | undefined => {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null ? parsed : undefined;
  } catch {
    return undefined;
  }
};
