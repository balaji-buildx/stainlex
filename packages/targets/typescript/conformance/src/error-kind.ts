import type { IDriverError } from './interfaces/i-driver-error';
import type { IErrorKindRule } from './interfaces/i-error-kind-rule';

/**
 * The neutral kind of an error a call ends in.
 *
 * @remarks
 * Mirrors `ErrorKind` in `@stainlex/conformance`, value for value (see `interfaces/i-json-value.ts`
 * for why the template keeps its own copy).
 */
export enum ErrorKind {
  /** The connection failed, other than by a time limit. */
  connection = 'connection',
  /** A time limit ran out. */
  timeout = 'timeout',
  /** The caller aborted the call. */
  abort = 'abort',
  /** The server answered with an error status. */
  status = 'status',
  /** The client refused before any request, for example in its constructor. */
  client = 'client',
}

/**
 * The class-name rules, tried in this order: a subclass rule comes before its base class's, so an
 * `APIConnectionTimeoutError` (which extends `APIConnectionError`) is `timeout` and an
 * `APIUserAbortError` (which extends `APIError`) is `abort`, never `status` (Review Focus 1).
 * The names are the runtime surface the harness plan's cross-plan assumption 4 lists.
 */
const errorKindRules: readonly IErrorKindRule[] = [
  { className: 'APIUserAbortError', kind: ErrorKind.abort },
  { className: 'APIConnectionTimeoutError', kind: ErrorKind.timeout },
  { className: 'APIConnectionError', kind: ErrorKind.connection },
];

/** The base class whose instances with a numeric `status` are `status`, after the rules above. */
const statusErrorClassName = 'APIError';

/**
 * The neutral key of each keyed error class, which the harness compares in place of the class name.
 * The status classes come from M2a task 31 (F16 contract 1). `APIError` itself is `api`, the key of a
 * status with no class of its own (418, say); a status class is found first because the prototype
 * chain is read nearest first. standardwebhooks' `WebhookVerificationError` is `webhook_verification`
 * (F17, M2b task 81): a generated webhook-unwrap method raises it for a missing header, a bad
 * signature or a stale timestamp, so a scenario can tell it from the plain `Error` a missing key
 * throws. It extends `Error` only, so it is always kind `client` and never shadows a status class.
 */
const errorClassKeys: ReadonlyMap<string, string> = new Map([
  ['BadRequestError', 'bad_request'],
  ['AuthenticationError', 'authentication'],
  ['PermissionDeniedError', 'permission_denied'],
  ['NotFoundError', 'not_found'],
  ['ConflictError', 'conflict'],
  ['UnprocessableEntityError', 'unprocessable_entity'],
  ['RateLimitError', 'rate_limit'],
  ['InternalServerError', 'internal_server'],
  [statusErrorClassName, 'api'],
  ['WebhookVerificationError', 'webhook_verification'],
]);

/**
 * Lists the class names along an object's prototype chain, its own class first.
 *
 * @remarks
 * Classified by name rather than `instanceof`, because the driver must not import the SDK's classes
 * by path, and the names are stable across every generated SDK.
 *
 * @param caught - the thrown object.
 * @returns the constructor names, nearest first.
 */
function listClassNames(caught: object): string[] {
  const classNames: string[] = [];

  for (
    let prototype = Reflect.getPrototypeOf(caught);
    prototype !== null;
    prototype = Reflect.getPrototypeOf(prototype)
  ) {
    const owner: unknown = Reflect.get(prototype, 'constructor');

    if (typeof owner === 'function') {
      classNames.push(owner.name);
    }
  }

  return classNames;
}

/**
 * Decides the kind from the class names and the status: the rules in order, then `APIError` with a
 * numeric status, then `client` for anything else (a `<Client>Error`, a `TypeError`).
 *
 * @param classNames - the error's prototype chain, nearest first.
 * @param status - its numeric status, or `null`.
 * @returns the kind.
 */
function classifyError(classNames: readonly string[], status: number | null): ErrorKind {
  const rule = errorKindRules.find((candidate) => classNames.includes(candidate.className));

  if (rule !== undefined) {
    return rule.kind;
  }

  return classNames.includes(statusErrorClassName) && status !== null
    ? ErrorKind.status
    : ErrorKind.client;
}

/**
 * Finds the neutral class key of a status or client error: the key of the nearest class in its chain
 * that has one. A `connection`, `timeout` or `abort` error has no key, because those classes also
 * extend `APIError`, and `api` would misname them. A `client` error keeps one: an `APIError` with no
 * status, which an SSE `error` event raises (F14 acceptance 2), is `api`, while a `<Client>Error` or a
 * `TypeError` has no keyed class in its chain and stays `null`, and a standardwebhooks
 * `WebhookVerificationError` is `webhook_verification` (F17, M2b task 81).
 *
 * @param classNames - the error's prototype chain, nearest first.
 * @param kind - the kind already decided for it.
 * @returns the key, or `null` for an error that is neither a status nor a keyed client error.
 */
function resolveErrorClass(classNames: readonly string[], kind: ErrorKind): string | null {
  if (kind !== ErrorKind.status && kind !== ErrorKind.client) {
    return null;
  }
  const keyedClassName = classNames.find((className) => errorClassKeys.has(className));
  return keyedClassName === undefined ? null : (errorClassKeys.get(keyedClassName) ?? null);
}

/**
 * Reports a thrown value as the error outcome of a call.
 *
 * @param caught - whatever the client constructor or the call threw or rejected with.
 * @returns the error: its kind, class name, message, numeric `status` (else `null`), own string
 * `requestID` (else `null`) and neutral `errorClass` (else `null`).
 */
export function toDriverError(caught: unknown): IDriverError {
  if (typeof caught !== 'object' || caught === null) {
    return {
      kind: ErrorKind.client,
      className: typeof caught,
      message: String(caught),
      status: null,
      requestID: null,
      errorClass: null,
    };
  }

  const classNames = listClassNames(caught);
  const status: unknown = Reflect.get(caught, 'status');
  // The error's own property only, never one it inherits.
  const requestID: unknown = Object.getOwnPropertyDescriptor(caught, 'requestID')?.value;
  const message: unknown = Reflect.get(caught, 'message');
  const numericStatus = typeof status === 'number' ? status : null;
  const kind = classifyError(classNames, numericStatus);

  return {
    kind,
    className: classNames[0] ?? typeof caught,
    message: typeof message === 'string' ? message : '',
    status: numericStatus,
    requestID: typeof requestID === 'string' ? requestID : null,
    errorClass: resolveErrorClass(classNames, kind),
  };
}
