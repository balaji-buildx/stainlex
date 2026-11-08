import { requestIDHeader } from '../internal/headers';

/**
 * The root of every error this SDK throws.
 *
 * Client-side failures, such as a missing API key or an ambiguous base URL, are thrown as this class
 * directly; anything to do with a request is an `APIError`.
 */
export class StainlexError extends Error {}

export class APIError<
  TStatus extends number | undefined = number | undefined,
  THeaders extends Headers | undefined = Headers | undefined,
  TError extends object | undefined = object | undefined,
> extends StainlexError {
  /** The failed response's status code; `undefined` when no response arrived. */
  readonly status: TStatus;
  /** The failed response's headers; `undefined` when no response arrived. */
  readonly headers: THeaders;
  /** The failed response's body, parsed from JSON; `undefined` when it had none or it was not JSON. */
  readonly error: TError;
  /**
   * The failed response's request ID, from its `x-request-id` header: `null` when the response did not
   * send one, and `undefined` when no response arrived.
   */
  readonly requestID: string | null | undefined;

  constructor(status: TStatus, error: TError, message: string | undefined, headers: THeaders) {
    super(APIError.makeMessage(status, error, message));
    this.status = status;
    this.headers = headers;
    this.requestID = headers?.get(requestIDHeader);
    this.error = error;
  }

  /**
   * `"<status> <detail>"`, where the detail is the body's `message` field, else the whole body as JSON,
   * else the fallback message.
   */
  private static makeMessage(
    status: number | undefined,
    error: object | undefined,
    message: string | undefined,
  ): string {
    const detail = APIError.describeBody(error) ?? message;
    const hasStatus = status !== undefined && status !== 0;
    const hasDetail = detail !== undefined && detail !== '';

    if (hasStatus && hasDetail) {
      return `${status} ${detail}`;
    }
    if (hasStatus) {
      return `${status} status code (no body)`;
    }
    if (hasDetail) {
      return detail;
    }
    return '(no status code or body)';
  }

  private static describeBody(error: object | undefined): string | undefined {
    if (error === undefined) {
      return undefined;
    }
    const message: unknown = 'message' in error ? error.message : undefined;
    const hasMessage = Boolean(message);
    if (!hasMessage) {
      return JSON.stringify(error);
    }
    return typeof message === 'string' ? message : JSON.stringify(message);
  }

  /**
   * Builds the error for a failed request: a connection error when there is no response, otherwise the
   * status class for `status`, or `APIError` itself for a status with no class of its own.
   */
  static generate(
    status: number | undefined,
    errorResponse: object | undefined,
    message: string | undefined,
    headers: Headers | undefined,
  ): APIError {
    if (status === undefined || status === 0 || headers === undefined) {
      return new APIConnectionError({
        message,
        cause: errorResponse instanceof Error ? errorResponse : undefined,
      });
    }

    switch (status) {
      case 400:
        return new BadRequestError(status, errorResponse, message, headers);
      case 401:
        return new AuthenticationError(status, errorResponse, message, headers);
      case 403:
        return new PermissionDeniedError(status, errorResponse, message, headers);
      case 404:
        return new NotFoundError(status, errorResponse, message, headers);
      case 409:
        return new ConflictError(status, errorResponse, message, headers);
      case 422:
        return new UnprocessableEntityError(status, errorResponse, message, headers);
      case 429:
        return new RateLimitError(status, errorResponse, message, headers);
      default:
        return status >= 500 ?
            new InternalServerError(status, errorResponse, message, headers)
          : new APIError(status, errorResponse, message, headers);
    }
  }
}

export class APIUserAbortError extends APIError<undefined, undefined, undefined> {
  constructor({ message }: { message?: string | undefined } = {}) {
    super(undefined, undefined, message ?? 'Request was aborted.', undefined);
  }
}

export class APIConnectionError extends APIError<undefined, undefined, undefined> {
  constructor({ message, cause }: { message?: string | undefined; cause?: Error | undefined }) {
    super(undefined, undefined, message ?? 'Connection error.', undefined);
    if (cause !== undefined) {
      // `cause` is assigned rather than passed to `super`, because the `Error` constructor's options
      // argument is ES2022 and this SDK supports older runtimes.
      Object.assign(this, { cause });
    }
  }
}

export class APIConnectionTimeoutError extends APIConnectionError {
  constructor({ message }: { message?: string | undefined } = {}) {
    super({ message: message ?? 'Request timed out.' });
  }
}

export class BadRequestError extends APIError<400, Headers> {}

export class AuthenticationError extends APIError<401, Headers> {}

export class PermissionDeniedError extends APIError<403, Headers> {}

export class NotFoundError extends APIError<404, Headers> {}

export class ConflictError extends APIError<409, Headers> {}

export class UnprocessableEntityError extends APIError<422, Headers> {}

export class RateLimitError extends APIError<429, Headers> {}

export class InternalServerError extends APIError<number, Headers> {}
