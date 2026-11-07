import type { BaseStainlexClient } from '../../client';
import { requestIDHeader } from '../headers';
import type { FinalRequestOptions } from '../request-options';

/** One method of a {@link Logger}: a message, then any values worth printing beside it. */
type LogFn = (message: string, ...rest: unknown[]) => void;

/**
 * Where the client writes its log lines: `console`, unless the `logger` option gives another object
 * with the same four methods.
 */
export type Logger = {
  error: LogFn;
  warn: LogFn;
  info: LogFn;
  debug: LogFn;
};

/** How much the client logs: nothing (`off`), or every line at this level and the levels above it. */
export type LogLevel = 'off' | 'error' | 'warn' | 'info' | 'debug';

/** Each level's rank: a line is written when its level's rank is at most the client's. */
const levelRanks: Record<LogLevel, number> = {
  off: 0,
  error: 200,
  warn: 300,
  info: 400,
  debug: 500,
};

/** The headers whose values a log line always writes as `***`, whatever the SDK's schemes. */
const alwaysRedactedHeaders: readonly string[] = ['authorization', 'cookie', 'set-cookie'];

/** What a redacted value is written as. */
const redactedValue = '***';

/** Whether a text is one of the five levels. */
const isLogLevel = (value: string): value is LogLevel =>
  Object.prototype.hasOwnProperty.call(levelRanks, value);

/**
 * Reads a log level from one source, the `logLevel` option or the log environment variable.
 *
 * @param maybeLevel - the source's value; `undefined` or empty when the source gives none.
 * @param sourceName - how the warning names the source, such as `ClientOptions.logLevel`.
 * @param client - the client, whose logger the warning goes to.
 * @returns the level, or `undefined` when the source gives none or gives a value that is not a level,
 *   which is warned about and ignored.
 */
export const parseLogLevel = (
  maybeLevel: string | undefined,
  sourceName: string,
  client: BaseStainlexClient,
): LogLevel | undefined => {
  if (maybeLevel === undefined || maybeLevel === '') {
    return undefined;
  }
  if (isLogLevel(maybeLevel)) {
    return maybeLevel;
  }
  loggerFor(client).warn(
    `${sourceName} was set to ${JSON.stringify(maybeLevel)}, expected one of ${JSON.stringify(
      Object.keys(levelRanks),
    )}`,
  );
  return undefined;
};

/** A log method that writes nothing. */
const noop = (): void => undefined;

/**
 * The leveled logger last made for each logger, with the level it was made for, so the four methods
 * are not bound again on every line.
 */
const cachedLoggers = new WeakMap<Logger, [LogLevel, Logger]>();

/**
 * One method of a leveled logger: the logger's own method, bound so its stack trace stays intact,
 * when the client's level lets the line through, else {@link noop}.
 */
const makeLogFn = (fnLevel: keyof Logger, logger: Logger, logLevel: LogLevel): LogFn =>
  levelRanks[fnLevel] > levelRanks[logLevel] ? noop : logger[fnLevel].bind(logger);

/**
 * The client's logger, with every method above the client's log level replaced by one that writes
 * nothing.
 *
 * @param client - the client.
 * @returns the leveled logger, cached per logger and level.
 */
export function loggerFor(client: BaseStainlexClient): Logger {
  const { logger } = client;
  const logLevel = client.logLevel ?? 'off';
  const cached = cachedLoggers.get(logger);
  if (cached?.[0] === logLevel) {
    return cached[1];
  }
  const levelLogger: Logger = {
    error: makeLogFn('error', logger, logLevel),
    warn: makeLogFn('warn', logger, logLevel),
    info: makeLogFn('info', logger, logLevel),
    debug: makeLogFn('debug', logger, logLevel),
  };
  cachedLoggers.set(logger, [logLevel, levelLogger]);
  return levelLogger;
}

/** What a debug line prints about a request or a response, after `formatRequestDetails`. */
export type RequestLogDetails = {
  options?: FinalRequestOptions | undefined;
  headers?: Headers | Record<string, string> | undefined;
  retryOfRequestLogID?: string | undefined;
  retryOf?: string | undefined;
  url?: string | undefined;
  status?: number | undefined;
  method?: string | undefined;
  durationMs?: number | undefined;
  message?: unknown;
};

/** Whether a header or query parameter's value is written as `***`, its name read without case. */
const isRedacted = (name: string, redactedNames: readonly string[]): boolean => {
  const lowerName = name.toLowerCase();
  return (
    alwaysRedactedHeaders.includes(lowerName) ||
    redactedNames.some((redactedName) => redactedName.toLowerCase() === lowerName)
  );
};

/** A headers object or record as a record, each redacted value written as `***`. */
const redactHeaders = (
  headers: Headers | Record<string, string>,
  redactedNames: readonly string[],
): Record<string, string> => {
  const entries: Array<[string, string]> = [];
  if (headers instanceof Headers) {
    headers.forEach((value, name) => entries.push([name, value]));
  } else {
    entries.push(...Object.entries(headers));
  }
  return Object.fromEntries(
    entries.map(([name, value]) => [name, isRedacted(name, redactedNames) ? redactedValue : value]),
  );
};

/** Decodes one query-string component, or gives it back as it is when it is not valid encoding. */
const decodeQueryComponent = (component: string): string => {
  try {
    return decodeURIComponent(component.replace(/\+/g, ' '));
  } catch {
    return component;
  }
};

/**
 * A URL with the value of each redacted query parameter written as `***`. The rest of the URL is
 * kept exactly as it was, so a log shows what was sent; a text that is not a URL is kept too.
 *
 * @param url - the URL a request was sent to.
 * @param redactedNames - the SDK's redacted query parameter names.
 * @returns the URL to log.
 */
export const redactURL = (url: string, redactedNames: readonly string[]): string => {
  const queryStart = url.indexOf('?');
  if (queryStart === -1) {
    return url;
  }
  const fragmentStart = url.indexOf('#', queryStart);
  const queryEnd = fragmentStart === -1 ? url.length : fragmentStart;
  const pairs = url.slice(queryStart + 1, queryEnd).split('&');
  const redactedPairs = pairs.map((pair) => {
    const separator = pair.indexOf('=');
    const name = separator === -1 ? pair : pair.slice(0, separator);
    return separator !== -1 && isRedacted(decodeQueryComponent(name), redactedNames) ?
        `${name}=${redactedValue}`
      : pair;
  });
  return `${url.slice(0, queryStart + 1)}${redactedPairs.join('&')}${url.slice(queryEnd)}`;
};

/**
 * Prepares what a debug line prints about a request or response, so no credential reaches the log.
 *
 * - The options lose their `headers`: the built headers are printed instead, and a call's own headers
 *   can carry a credential, as the OAuth2 token request's `Authorization: Basic` does.
 * - Each header named `authorization`, `cookie` or `set-cookie`, or in `redactedNames`, is `***`.
 * - Each query parameter of the URL named in `redactedNames` is `***`.
 * - `retryOfRequestLogID` is printed as `retryOf`, and only when it is set.
 *
 * @param details - what to print. It is changed in place.
 * @param redactedNames - the SDK's API-key header and query names, which its client writes (N5); a
 *   deviation from the reference SDK, whose list is fixed.
 * @returns `details`.
 */
export const formatRequestDetails = (
  details: RequestLogDetails,
  redactedNames: readonly string[],
): RequestLogDetails => {
  if (details.options !== undefined) {
    const { headers: _headers, ...options } = details.options;
    details.options = options;
  }
  if (details.headers !== undefined) {
    details.headers = redactHeaders(details.headers, redactedNames);
  }
  if (details.url !== undefined) {
    details.url = redactURL(details.url, redactedNames);
  }
  if ('retryOfRequestLogID' in details) {
    if (details.retryOfRequestLogID !== undefined) {
      details.retryOf = details.retryOfRequestLogID;
    }
    delete details.retryOfRequestLogID;
  }
  return details;
};

/** What every log line of one attempt of a request shares. */
export type AttemptLog = {
  client: BaseStainlexClient;
  /** The SDK's API-key header and query names, which `formatRequestDetails` redacts. */
  redactedNames: readonly string[];
  /** The attempt's own ID, `log_` and six hex digits: not an API request ID, only for the log. */
  requestLogID: string;
  /** The ID of the call's first attempt, when this attempt is a retry. */
  retryOfRequestLogID: string | undefined;
  /** The ID a retry of this attempt names as the attempt it retries: the call's first attempt's. */
  retryLogID: string;
  /** The method, as the request was built. */
  method: string;
  /** The URL, redacted. */
  url: string;
  /** When the attempt was sent, in milliseconds since the epoch. */
  startTime: number;
};

/** What `logAttemptStart` needs of the attempt. */
export type AttemptStart = {
  options: FinalRequestOptions;
  url: string;
  headers: Headers;
  retryOfRequestLogID: string | undefined;
};

/**
 * Starts the log of one attempt: gives it an ID and writes the debug line `[<id>] sending request`,
 * with the method, URL, options and built headers, redacted.
 *
 * @param client - the client.
 * @param redactedNames - the SDK's API-key header and query names.
 * @param attempt - the attempt's options, URL and headers, and the call's first attempt's ID.
 * @returns what the attempt's later lines share.
 */
export function logAttemptStart(
  client: BaseStainlexClient,
  redactedNames: readonly string[],
  attempt: AttemptStart,
): AttemptLog {
  const requestLogID = `log_${((Math.random() * (1 << 24)) | 0).toString(16).padStart(6, '0')}`;
  const { options, url, headers, retryOfRequestLogID } = attempt;
  loggerFor(client).debug(
    `[${requestLogID}] sending request`,
    formatRequestDetails(
      { retryOfRequestLogID, method: options.method, url, options, headers },
      redactedNames,
    ),
  );
  return {
    client,
    redactedNames,
    requestLogID,
    retryOfRequestLogID,
    retryLogID: retryOfRequestLogID ?? requestLogID,
    method: options.method,
    url: redactURL(url, redactedNames),
    startTime: Date.now(),
  };
}

/** The decision written after a failed attempt that is retried. */
const retryingMessage = (retriesRemaining: number): string =>
  `retrying, ${retriesRemaining} attempts remaining`;

/**
 * Writes the lines of an attempt that got no response: an info line saying whether it timed out or
 * failed and whether it is retried, and a debug line with its URL, duration and error message.
 *
 * @param log - the attempt's log.
 * @param failure - why it got no response.
 * @param isTimeout - whether it timed out.
 * @param retriesRemaining - how many retries remain; `0` means none follows.
 */
export function logConnectionFailure(
  log: AttemptLog,
  failure: Error,
  isTimeout: boolean,
  retriesRemaining: number,
): void {
  const decision = retriesRemaining > 0 ? retryingMessage(retriesRemaining) : 'error; no more retries left';
  const what = `[${log.requestLogID}] connection ${isTimeout ? 'timed out' : 'failed'}`;
  const logger = loggerFor(log.client);
  logger.info(`${what} - ${decision}`);
  logger.debug(
    `${what} (${decision})`,
    formatRequestDetails(
      {
        retryOfRequestLogID: log.retryOfRequestLogID,
        url: log.url,
        durationMs: Date.now() - log.startTime,
        message: failure.message,
      },
      log.redactedNames,
    ),
  );
}

/** Writes the lines of a response that succeeded: an info line, and the debug line `response start`. */
export function logResponse(log: AttemptLog, response: Response): void {
  writeResponseLines(log, response, undefined, undefined);
}

/** Writes the lines of a failed response that is retried, with the retries remaining. */
export function logRetriedResponse(log: AttemptLog, response: Response, retriesRemaining: number): void {
  writeResponseLines(log, response, retryingMessage(retriesRemaining), undefined);
}

/**
 * Writes the lines of a failed response that is thrown: whether it could have been retried, and the
 * body text when it is not JSON.
 */
export function logFailedResponse(
  log: AttemptLog,
  response: Response,
  isRetryable: boolean,
  message: string | undefined,
): void {
  writeResponseLines(
    log,
    response,
    isRetryable ? 'error; no more retries left' : 'error; not retryable',
    message,
  );
}

/**
 * Writes the two lines of a response. The info line is `[<id>, retryOf: <id>, x-request-id: "<id>"]
 * <method> <url> succeeded|failed with status <status> in <ms>ms`, then ` - <decision>` for a failed
 * response. The debug line is `response start`, or `response error (<decision>)`, with the URL,
 * status, headers and duration, redacted.
 */
function writeResponseLines(
  log: AttemptLog,
  response: Response,
  decision: string | undefined,
  message: string | undefined,
): void {
  const durationMs = Date.now() - log.startTime;
  const retryOf = log.retryOfRequestLogID === undefined ? '' : `, retryOf: ${log.retryOfRequestLogID}`;
  const requestID = response.headers.get(requestIDHeader);
  const requestIDText = requestID === null ? '' : `, ${requestIDHeader}: ${JSON.stringify(requestID)}`;
  const responseInfo = `[${log.requestLogID}${retryOf}${requestIDText}] ${log.method} ${log.url} ${
    response.ok ? 'succeeded' : 'failed'
  } with status ${response.status} in ${durationMs}ms`;
  const logger = loggerFor(log.client);
  logger.info(decision === undefined ? responseInfo : `${responseInfo} - ${decision}`);
  logger.debug(
    decision === undefined ?
      `[${log.requestLogID}] response start`
    : `[${log.requestLogID}] response error (${decision})`,
    formatRequestDetails(
      {
        retryOfRequestLogID: log.retryOfRequestLogID,
        url: response.url === '' ? log.url : response.url,
        status: response.status,
        headers: response.headers,
        ...(message === undefined ? {} : { message }),
        durationMs,
      },
      log.redactedNames,
    ),
  );
}
