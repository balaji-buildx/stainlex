import { describe, expect, it } from 'vitest';

import { castToError, isAbortError } from './errors';

describe('castToError', () => {
  it("keeps a plain object's message", () => {
    expect(castToError({ message: 'boom' }).message).toContain('boom');
  });

  it('returns an Error as is, and wraps a string', () => {
    const error = new Error('x');

    expect(castToError(error)).toBe(error);
    expect(castToError('text').message).toBe('text');
  });
});

describe('isAbortError', () => {
  it('is true for an error named AbortError and false for others', () => {
    expect(isAbortError(new DOMException('stop', 'AbortError'))).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
    expect(isAbortError(undefined)).toBe(false);
  });
});
