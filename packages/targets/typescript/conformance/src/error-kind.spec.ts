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
    });
    expect(toDriverError(new TypeError('bad'))).toEqual({
      kind: ErrorKind.client,
      className: 'TypeError',
      message: 'bad',
      status: null,
      requestID: null,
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
    });
  });

  it('standardwebhooks WebhookVerificationError, as a missing header raises it, is client (task 66)', () => {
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

    /** An error whose request id is a prototype getter, not its own property. */
    class InheritedIdError extends APIConnectionError {
      get requestID(): string {
        return inheritedId;
      }
    }

    expect(toDriverError(new InheritedIdError({})).requestID).toBeNull();
  });
});
