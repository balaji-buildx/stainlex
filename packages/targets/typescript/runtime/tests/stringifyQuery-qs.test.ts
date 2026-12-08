// Unit tests of `stringifyQuery` in an SDK that encodes its query strings through the vendored qs
// (`internal/qs`). This template ships as `tests/stringifyQuery.test.ts` in place of the runtime
// encoder's tests, and only in such an SDK, where `internal/utils/query` is the qs encoder
// (`runtime/src/internal/utils/query-qs.ts`, shipped at that path).

import { stringifyQuery } from '../src/internal/utils/query';

describe('stringifyQuery', () => {
  const encodingCases: ReadonlyArray<readonly [object, string]> = [
    [{ a: '1', b: 2, c: true }, 'a=1&b=2&c=true'],
    [{ a: null, b: false, c: undefined }, 'a=&b=false'],
    [{ 'a/b': 1.28341 }, `${encodeURIComponent('a/b')}=1.28341`],
    [{ q: 'x y' }, 'q=x%20y'],
    [{ q: "it's (fine)!" }, 'q=it%27s%20%28fine%29%21'],
  ];

  for (const [input, expected] of encodingCases) {
    it(`${JSON.stringify(input)} -> ${expected}`, () => {
      expect(stringifyQuery(input)).toEqual(expected);
    });
  }

  it('writes an array in the given array format', () => {
    expect(stringifyQuery({ ids: ['a', 'b'] }, { arrayFormat: 'comma', nestedFormat: 'brackets' })).toBe(
      'ids=a%2Cb',
    );
    expect(stringifyQuery({ ids: ['a', 'b'] }, { arrayFormat: 'repeat', nestedFormat: 'brackets' })).toBe(
      'ids=a&ids=b',
    );
  });

  it('writes a nested object with bracketed or dotted members', () => {
    const query = { tags: { team: 'core', env: 'prod' } };

    expect(stringifyQuery(query, { arrayFormat: 'comma', nestedFormat: 'brackets' })).toBe(
      'tags%5Bteam%5D=core&tags%5Benv%5D=prod',
    );
    expect(stringifyQuery(query, { arrayFormat: 'comma', nestedFormat: 'dots' })).toBe(
      'tags.team=core&tags.env=prod',
    );
  });
});
