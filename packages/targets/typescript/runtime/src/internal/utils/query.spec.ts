import { describe, expect, it } from 'vitest';

import { stringifyQuery } from './query';

/** The name and value pairs a query string decodes to, in order. */
function decode(query: object): Array<[string, string]> {
  return [...new URLSearchParams(stringifyQuery(query)).entries()];
}

describe('stringifyQuery', () => {
  it('joins an array into one comma-separated value, encoded as the URL encodes it', () => {
    expect(stringifyQuery({ tags: ['a', 'b'], q: 'x y' })).toBe('tags=a%2Cb&q=x+y');
  });

  it('encodes {a: {b: 1}} as a[b]=1', () => {
    expect(stringifyQuery({ a: { b: 1 } })).toBe('a%5Bb%5D=1');
  });

  it('writes a nested object depth first in key order, with arrays comma separated', () => {
    expect(
      decode({
        filter: { status: 'open', range: { from: 1, to: 2 }, tags: ['x', 'y'] },
        page: 3,
      }),
    ).toEqual([
      ['filter[status]', 'open'],
      ['filter[range][from]', '1'],
      ['filter[range][to]', '2'],
      ['filter[tags]', 'x,y'],
      ['page', '3'],
    ]);
  });

  it('leaves out an undefined member and sends null empty', () => {
    expect(decode({ a: { b: undefined, c: null }, d: undefined })).toEqual([['a[c]', '']]);
  });

  it('refuses an object inside an array, which has no default encoding', () => {
    expect(() => stringifyQuery({ a: [{ b: 1 }] })).toThrow(
      'Cannot encode the query parameter a: an object inside an array is not supported.',
    );
  });

  it('refuses a value that is not a plain object, array, string, number, boolean or null', () => {
    expect(() => stringifyQuery({ a: Symbol('s') })).toThrow(
      'Cannot encode the query parameter a: only plain objects, arrays, strings, numbers, booleans and null are supported, not a symbol.',
    );
  });
});
