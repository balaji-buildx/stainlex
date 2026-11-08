// Unit tests of `stringifyQuery`, the encoder of every request's query string. Each test names the
// format it encodes with, so none depends on which format this SDK's config picks.

import { stringifyQuery, type QueryFormat } from '../src/internal/utils/query';

/** Builds a format with the given array format and bracketed nesting. */
const withArrays = (arrayFormat: QueryFormat['arrayFormat']): QueryFormat => ({
  arrayFormat,
  nestedFormat: 'brackets',
});

const comma = withArrays('comma');

describe('stringifyQuery', () => {
  const encodingCases: ReadonlyArray<readonly [object, string]> = [
    [{ a: '1', b: 2, c: true }, 'a=1&b=2&c=true'],
    [{ a: null, b: false, c: undefined }, 'a=&b=false'],
    [{ 'a/b': 1.28341 }, `${encodeURIComponent('a/b')}=1.28341`],
    [{ q: 'x y' }, 'q=x%20y'],
    [
      { 'a/b': 'c/d', 'e=f': 'g&h' },
      `${encodeURIComponent('a/b')}=${encodeURIComponent('c/d')}&${encodeURIComponent('e=f')}=${encodeURIComponent('g&h')}`,
    ],
  ];

  for (const [input, expected] of encodingCases) {
    it(`${JSON.stringify(input)} -> ${expected}`, () => {
      expect(stringifyQuery(input, comma)).toEqual(expected);
    });
  }

  it('writes an array as one comma-separated value under comma', () => {
    expect(stringifyQuery({ ids: ['a', 'b'] }, comma)).toBe('ids=a%2Cb');
  });

  it('writes an array as one pair per item under repeat', () => {
    expect(stringifyQuery({ ids: ['a', 'b'] }, withArrays('repeat'))).toBe('ids=a&ids=b');
  });

  it('writes an array with the index in the key under indices', () => {
    expect(stringifyQuery({ ids: ['a', 'b'] }, withArrays('indices'))).toBe('ids%5B0%5D=a&ids%5B1%5D=b');
  });

  it('writes an array with empty brackets in the key under brackets', () => {
    expect(stringifyQuery({ ids: ['a', 'b'] }, withArrays('brackets'))).toBe('ids%5B%5D=a&ids%5B%5D=b');
  });

  it('writes a nested object with bracketed or dotted members', () => {
    const query = { filter: { status: 'open', range: { from: 1 } } };

    expect(stringifyQuery(query, comma)).toBe('filter%5Bstatus%5D=open&filter%5Brange%5D%5Bfrom%5D=1');
    expect(stringifyQuery(query, { arrayFormat: 'comma', nestedFormat: 'dots' })).toBe(
      'filter.status=open&filter.range.from=1',
    );
  });

  it('refuses an object inside an array except under indices', () => {
    const query = { items: [{ name: 'x' }] };

    for (const arrayFormat of ['comma', 'repeat', 'brackets'] as const) {
      expect(() => stringifyQuery(query, withArrays(arrayFormat))).toThrow(
        'an object inside an array is not supported',
      );
    }
    expect(stringifyQuery(query, withArrays('indices'))).toBe('items%5B0%5D%5Bname%5D=x');
  });

  const returnOne = (): number => 1;

  for (const value of [Symbol('s'), returnOne, 1n]) {
    it(`refuses a ${typeof value}`, () => {
      expect(() => stringifyQuery({ value }, comma)).toThrow(`not a ${typeof value}`);
    });
  }
});
