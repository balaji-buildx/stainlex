import { describe, expect, it } from 'vitest';

import { APIConnectionError, APIError, APIUserAbortError, NotFoundError } from './error';

describe('APIError', () => {
  it('APIError reads requestID from x-request-id', () => {
    const notFound = APIError.generate(
      404,
      { message: 'no such card' },
      undefined,
      new Headers({ 'x-request-id': 'req_9' }),
    );

    expect(notFound).toBeInstanceOf(NotFoundError);
    expect(notFound.requestID).toBe('req_9');
    expect(notFound.message).toBe('404 no such card');
  });

  it('a response without the header gives a requestID of null', () => {
    const statusError = new APIError(418, undefined, undefined, new Headers());

    expect(statusError.requestID).toBeNull();
  });

  it('connection and abort errors, which have no response headers, give a requestID of undefined', () => {
    expect(new APIConnectionError({}).requestID).toBeUndefined();
    expect(new APIUserAbortError().requestID).toBeUndefined();
  });
});
