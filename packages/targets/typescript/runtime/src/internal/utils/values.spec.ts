import { describe, expect, it } from 'vitest';

import { isAbsoluteURL, isEmptyObj, safeJSON } from './values';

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

describe('isEmptyObj', () => {
  it('treats null and {} as empty', () => {
    expect(isEmptyObj(null)).toBe(true);
    expect(isEmptyObj({})).toBe(true);
    expect(isEmptyObj({ a: 1 })).toBe(false);
  });
});
