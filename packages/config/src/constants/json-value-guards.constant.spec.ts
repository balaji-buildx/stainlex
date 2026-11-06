import { describe, expect, it } from 'vitest';

import { isJsonArray, isJsonObject, isJsonValue } from './json-value-guards.constant.js';

describe('the JSON value guards', () => {
  it('tells a JSON object from an array, a scalar and nothing', () => {
    expect(isJsonObject({ a: 1 })).toBe(true);
    expect(isJsonObject([1])).toBe(false);
    expect(isJsonObject(null)).toBe(false);
    expect(isJsonObject(undefined)).toBe(false);
  });

  it('tells a JSON array from an object, a scalar and nothing', () => {
    expect(isJsonArray([1])).toBe(true);
    expect(isJsonArray({ a: 1 })).toBe(false);
    expect(isJsonArray('a')).toBe(false);
    expect(isJsonArray(undefined)).toBe(false);
  });

  it('accepts plain JSON all the way down, and nothing JSON cannot hold', () => {
    expect(isJsonValue({ a: [1, 'b', null, { c: true }] })).toBe(true);
    expect(isJsonValue({ a: [undefined] })).toBe(false);
    expect(isJsonValue(undefined)).toBe(false);
  });
});
