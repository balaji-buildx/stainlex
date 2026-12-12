import { isDeepStrictEqual } from 'node:util';

import type { JsonValue } from '@stainlex/config';
import { describe, expect, it } from 'vitest';

import { isJsonValueEqual } from './json-value-equality.function.js';

/** Pairs that cover every JSON shape: scalars, nesting, key order, length, type and the `Object.is` corners. */
const fixtures: ReadonlyArray<readonly [JsonValue, JsonValue]> = [
  ['a', 'a'],
  ['a', 'b'],
  [1, 1],
  [1, '1'],
  [0, -0],
  [Number.NaN, Number.NaN],
  [true, true],
  [true, false],
  [null, null],
  [null, 0],
  [[], []],
  [[], {}],
  [
    [1, 2],
    [1, 2],
  ],
  [
    [1, 2],
    [2, 1],
  ],
  [
    [1, 2],
    [1, 2, 3],
  ],
  [
    { a: 1, b: 2 },
    { b: 2, a: 1 },
  ],
  [{ a: 1 }, { a: 1, b: 2 }],
  [{ a: 1 }, { b: 1 }],
  [{ a: [1, { c: null }] }, { a: [1, { c: null }] }],
  [{ a: [1, { c: null }] }, { a: [1, { c: 0 }] }],
  [{ a: null }, { b: null }],
  [[null], [0]],
];

describe('isJsonValueEqual', () => {
  it('equals the node:util result on the comparison fixtures', () => {
    for (const [left, right] of fixtures) {
      expect(isJsonValueEqual(left, right), JSON.stringify([left, right])).toBe(
        isDeepStrictEqual(left, right),
      );
    }
  });
});
