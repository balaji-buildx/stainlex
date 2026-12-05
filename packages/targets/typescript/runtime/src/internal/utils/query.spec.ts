import { describe, expect, it } from 'vitest';

import { queryFormat, stringifyQuery, type QueryFormat } from './query';

/** The default format: `array_format: comma`, `nested_format: brackets`. */
const comma: QueryFormat = { arrayFormat: 'comma', nestedFormat: 'brackets' };

/** Builds a format with the given array format and bracketed nesting. */
function withArrays(arrayFormat: QueryFormat['arrayFormat']): QueryFormat {
  return { arrayFormat, nestedFormat: 'brackets' };
}

describe('stringifyQuery', () => {
  it('hypeman-ts-22f83f9d H1: with only the query, encodes it in the SDK query format', () => {
    expect(stringifyQuery({ ids: ['a', 'b'], b: 2 })).toBe(
      stringifyQuery({ ids: ['a', 'b'], b: 2 }, queryFormat),
    );
  });

  it('comma: {ids: [a, b], filter: {status: open}} gives ids=a%2Cb&filter%5Bstatus%5D=open', () => {
    expect(stringifyQuery({ ids: ['a', 'b'], filter: { status: 'open' } }, comma)).toBe(
      'ids=a%2Cb&filter%5Bstatus%5D=open',
    );
  });

  it('repeat + dots gives ids=a&ids=b&filter.status=open, never collapsed', () => {
    expect(
      stringifyQuery(
        { ids: ['a', 'b'], filter: { status: 'open' } },
        { arrayFormat: 'repeat', nestedFormat: 'dots' },
      ),
    ).toBe('ids=a&ids=b&filter.status=open');
  });

  it('indices gives ids%5B0%5D=a&ids%5B1%5D=b', () => {
    expect(stringifyQuery({ ids: ['a', 'b'] }, withArrays('indices'))).toBe('ids%5B0%5D=a&ids%5B1%5D=b');
  });

  it('brackets gives ids%5B%5D=a&ids%5B%5D=b', () => {
    expect(stringifyQuery({ ids: ['a', 'b'] }, withArrays('brackets'))).toBe('ids%5B%5D=a&ids%5B%5D=b');
  });

  it('null gives k=; undefined is dropped', () => {
    expect(stringifyQuery({ k: null, u: undefined, a: { b: undefined, c: null } }, comma)).toBe(
      'k=&a%5Bc%5D=',
    );
  });

  it('an object in an array throws under comma and encodes under indices', () => {
    const query = { items: [{ name: 'x' }] };

    for (const arrayFormat of ['comma', 'repeat', 'brackets'] as const) {
      expect(() => stringifyQuery(query, withArrays(arrayFormat)), arrayFormat).toThrow(
        'Cannot encode the query parameter items: an object inside an array is not supported.',
      );
    }
    expect(stringifyQuery(query, withArrays('indices'))).toBe('items%5B0%5D%5Bname%5D=x');
  });

  it('a space is %20', () => {
    expect(stringifyQuery({ q: 'x y' }, comma)).toBe('q=x%20y');
  });

  it('booleans are true and false, and a string such as an ISO 8601 date passes as given', () => {
    expect(stringifyQuery({ on: true, off: false, at: '2026-11-07T00:00:00Z' }, comma)).toBe(
      'on=true&off=false&at=2026-11-07T00%3A00%3A00Z',
    );
  });

  it('writes a nested object depth first in key order', () => {
    expect(
      stringifyQuery(
        { filter: { status: 'open', range: { from: 1, to: 2 }, tags: ['x', 'y'] }, page: 3 },
        { arrayFormat: 'comma', nestedFormat: 'dots' },
      ),
    ).toBe('filter.status=open&filter.range.from=1&filter.range.to=2&filter.tags=x%2Cy&page=3');
  });

  it('an object in an array under indices and dots takes a dotted member (UNCONFIRMED)', () => {
    expect(stringifyQuery({ items: [{ name: 'x' }] }, { arrayFormat: 'indices', nestedFormat: 'dots' })).toBe(
      'items%5B0%5D.name=x',
    );
  });

  it('a null item is k= under repeat, indices and brackets, and empty under comma (UNCONFIRMED)', () => {
    const query = { k: ['a', null] };

    expect(stringifyQuery(query, comma)).toBe('k=a%2C');
    expect(stringifyQuery(query, withArrays('repeat'))).toBe('k=a&k=');
    expect(stringifyQuery(query, withArrays('indices'))).toBe('k%5B0%5D=a&k%5B1%5D=');
    expect(stringifyQuery(query, withArrays('brackets'))).toBe('k%5B%5D=a&k%5B%5D=');
  });

  it('an empty array is k= under comma and sends nothing under the other formats (UNCONFIRMED)', () => {
    expect(stringifyQuery({ k: [] }, comma)).toBe('k=');
    expect(stringifyQuery({ k: [] }, withArrays('repeat'))).toBe('');
  });

  it('an undefined item is an empty slot under comma and dropped under the other formats (UNCONFIRMED)', () => {
    const query = { k: ['a', undefined] };

    expect(stringifyQuery(query, comma)).toBe('k=a%2C');
    expect(stringifyQuery(query, withArrays('repeat'))).toBe('k=a');
    expect(stringifyQuery(query, withArrays('indices'))).toBe('k%5B0%5D=a');
    expect(stringifyQuery(query, withArrays('brackets'))).toBe('k%5B%5D=a');
  });

  it('a nested array under brackets is k[][]=b (UNCONFIRMED)', () => {
    expect(stringifyQuery({ k: ['a', ['b']] }, withArrays('brackets'))).toBe('k%5B%5D=a&k%5B%5D%5B%5D=b');
  });

  it('a nested array is flattened under repeat (UNCONFIRMED)', () => {
    expect(stringifyQuery({ k: ['a', ['b', 'c']] }, withArrays('repeat'))).toBe('k=a&k=b&k=c');
  });

  it('refuses a value that is not a plain object, array, string, number, boolean or null', () => {
    expect(() => stringifyQuery({ a: Symbol('s') }, comma)).toThrow(
      'Cannot encode the query parameter a: only plain objects, arrays, strings, numbers, booleans and null are supported, not a symbol.',
    );
  });
});

describe('queryFormat', () => {
  it('holds the default formats as the template stand-ins, comma and brackets', () => {
    expect(queryFormat).toEqual({ arrayFormat: 'comma', nestedFormat: 'brackets' });
  });
});
