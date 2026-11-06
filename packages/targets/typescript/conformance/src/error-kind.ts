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
 * Reports a thrown value as the error outcome of a call.
 *
 * @param caught - whatever the client constructor or the call threw or rejected with.
 * @returns the error: its kind, class name, message, numeric `status` (else `null`) and own string
 * `requestID` (else `null`).
 */
export function toDriverError(caught: unknown): IDriverError {
  if (typeof caught !== 'object' || caught === null) {
    return {
      kind: ErrorKind.client,
      className: typeof caught,
      message: String(caught),
      status: null,
      requestID: null,
    };
  }

  const classNames = listClassNames(caught);
  const status: unknown = Reflect.get(caught, 'status');
  // The error's own property only, never one it inherits.
  const requestID: unknown = Object.getOwnPropertyDescriptor(caught, 'requestID')?.value;
  const message: unknown = Reflect.get(caught, 'message');
  const numericStatus = typeof status === 'number' ? status : null;

  return {
    kind: classifyError(classNames, numericStatus),
    className: classNames[0] ?? typeof caught,
    message: typeof message === 'string' ? message : '',
    status: numericStatus,
    requestID: typeof requestID === 'string' ? requestID : null,
  };
}
