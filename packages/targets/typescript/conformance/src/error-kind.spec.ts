import { Webhook } from 'standardwebhooks';
import { describe, expect, it } from 'vitest';

import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  NotFoundError,
  StainlexError,
} from '../../runtime/src/core/error';
import { ErrorKind, toDriverError } from './error-kind';

describe('toDriverError', () => {
  it('error kinds: timeout before connection, abort before status, 404 is status 404, TypeError is client', () => {
    const notFound = new NotFoundError(404, { message: 'no account' }, undefined, new Headers());
    // An abort that also carries a status, so only the rule order keeps it out of `status`.
    const statusCarryingAbort = Object.assign(new APIUserAbortError(), { status: 499 });

    expect(toDriverError(new APIConnectionTimeoutError()).kind).toBe(ErrorKind.timeout);
    expect(toDriverError(new APIConnectionError({ message: 'reset' })).kind).toBe(
      ErrorKind.connection,
    );
    expect(toDriverError(statusCarryingAbort).kind).toBe(ErrorKind.abort);
    expect(toDriverError(notFound)).toEqual({
      kind: ErrorKind.status,
      className: 'NotFoundError',
      message: '404 no account',
      status: 404,
      requestID: null,
      errorClass: 'not_found',
    });
    expect(toDriverError(new TypeError('bad'))).toEqual({
      kind: ErrorKind.client,
      className: 'TypeError',
      message: 'bad',
      status: null,
      requestID: null,
      errorClass: null,
    });
  });

  it('a client error, a status-less APIError and a thrown string are client', () => {
    expect(toDriverError(new StainlexError('missing apiKey')).kind).toBe(ErrorKind.client);
    expect(toDriverError(new APIError(undefined, undefined, 'odd', undefined)).kind).toBe(
      ErrorKind.client,
    );
    expect(toDriverError('boom')).toEqual({
      kind: ErrorKind.client,
      className: 'string',
      message: 'boom',
      status: null,
      requestID: null,
      errorClass: null,
    });
  });

  it('standardwebhooks WebhookVerificationError, as a missing header raises it, is client with the key webhook_verification (tasks 66, 81)', () => {
    let caught: unknown = null;
    try {
      new Webhook('whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw').verify('{}', {});
    } catch (error) {
      caught = error;
    }

    expect(toDriverError(caught)).toEqual({
      kind: ErrorKind.client,
      className: 'WebhookVerificationError',
      message: 'Missing required headers',
      status: null,
      requestID: null,
      errorClass: 'webhook_verification',
    });
  });

  it('a status-less APIError, as an SSE error event raises it, is client with the class key api (F14 acceptance 2)', () => {
    expect(
      toDriverError(new APIError(undefined, { message: 'overloaded' }, undefined, undefined)),
    ).toEqual({
      kind: ErrorKind.client,
      className: 'APIError',
      message: 'overloaded',
      status: null,
      requestID: null,
      errorClass: 'api',
    });
  });

  it("reports the error's own string requestID, and null for any other value", () => {
    const withRequestId = Object.assign(new APIConnectionError({}), { requestID: 'req_1' });
    const withNumericId = Object.assign(new APIConnectionError({}), { requestID: 7 });

    expect(toDriverError(withRequestId).requestID).toBe('req_1');
    expect(toDriverError(withNumericId).requestID).toBeNull();
  });

  it('ignores a requestID the error only inherits', () => {
    const inheritedId = 'req_inherited';

    /**
     * An error whose request id is a prototype getter, not its own property. It sits outside the
     * `APIError` tree, because `APIError` declares `requestID` as a field, which an accessor cannot
     * override.
     */
    class InheritedIdError extends Error {
      get requestID(): string {
        return inheritedId;
      }
    }

    expect(toDriverError(new InheritedIdError()).requestID).toBeNull();
  });

  it('a status error reports its neutral error class, and 418 is api (M2a task 31)', () => {
    const errorClassByStatus = [400, 401, 403, 404, 409, 422, 429, 500, 503, 418].map(
      (status) =>
        toDriverError(APIError.generate(status, undefined, undefined, new Headers())).errorClass,
    );

    expect(errorClassByStatus).toEqual([
      'bad_request',
      'authentication',
      'permission_denied',
      'not_found',
      'conflict',
      'unprocessable_entity',
      'rate_limit',
      'internal_server',
      'internal_server',
      'api',
    ]);
  });

  it('a connection, timeout, abort or client error reports no error class (M2a task 31)', () => {
    const errorClasses = [
      new APIConnectionError({}),
      new APIConnectionTimeoutError(),
      new APIUserAbortError(),
      new StainlexError('missing apiKey'),
    ].map((caught) => toDriverError(caught).errorClass);

    expect(errorClasses).toEqual([null, null, null, null]);
  });

  it('reads the requestID an APIError takes from x-request-id', () => {
    const notFound = APIError.generate(
      404,
      undefined,
      undefined,
      new Headers({ 'x-request-id': 'req_9' }),
    );

    expect(toDriverError(notFound).requestID).toBe('req_9');
  });
});
