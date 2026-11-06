import { describe, expect, it } from 'vitest';

import { StainlexError } from '../../core/error';
import { hasOwn, isAbsoluteURL, isEmptyObj, safeJSON, validatePositiveInteger } from './values';

describe('safeJSON', () => {
  it('is undefined for text that is not JSON: x', () => {
    expect(safeJSON('x')).toBeUndefined();
  });

  it('parses JSON text', () => {
    expect(safeJSON('{"a":1}')).toEqual({ a: 1 });
  });
});

describe('isAbsoluteURL', () => {
  it('is true with a scheme and false for a path', () => {
    expect(isAbsoluteURL('https://a.example/x')).toBe(true);
    expect(isAbsoluteURL('/x')).toBe(false);
  });
});

describe('validatePositiveInteger', () => {
  it('returns an integer of 0 or more', () => {
    expect(validatePositiveInteger('maxRetries', 2)).toBe(2);
  });

  it('refuses a fraction and a negative with the root error', () => {
    expect(() => validatePositiveInteger('maxRetries', 1.5)).toThrow(StainlexError);
    expect(() => validatePositiveInteger('maxRetries', -1)).toThrow('maxRetries must be a positive integer');
  });
});

describe('isEmptyObj and hasOwn', () => {
  it('treats null and {} as empty, and sees only own keys', () => {
    expect(isEmptyObj(null)).toBe(true);
    expect(isEmptyObj({})).toBe(true);
    expect(isEmptyObj({ a: 1 })).toBe(false);
    expect(hasOwn({ a: 1 }, 'a')).toBe(true);
    expect(hasOwn({ a: 1 }, 'toString')).toBe(false);
  });
});
