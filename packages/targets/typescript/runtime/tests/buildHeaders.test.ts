import { inspect } from 'node:util';

import { buildHeaders, type HeadersLike, type NullableHeaders } from '../src/internal/headers';

/** Writes merged headers as text, so one expected string states both the values and the removals. */
const describeNullableHeaders = (headers: NullableHeaders): string => {
  const values = [...headers.values.entries()].map(([name, value]) => `${inspect(name)}: ${inspect(value)}`);
  const removals = [...headers.nulls].map((name) => `${inspect(name)}: null`);
  const entries = [...values, ...removals];
  return entries.length === 0 ? 'NullableHeaders { }' : `NullableHeaders { ${entries.join(', ')} }`;
};

describe('buildHeaders', () => {
  const cases: Array<[title: string, input: HeadersLike[], expected: string]> = [
    [
      'reads a Headers object',
      [new Headers({ 'content-type': 'text/plain' })],
      `NullableHeaders { 'content-type': 'text/plain' }`,
    ],
    [
      'lets a later undefined leave the earlier value',
      [{ 'content-type': 'text/plain' }, { 'Content-Type': undefined }],
      `NullableHeaders { 'content-type': 'text/plain' }`,
    ],
    [
      'lets a later null remove the earlier value and remembers the removal',
      [{ 'content-type': 'text/plain' }, { 'Content-Type': null }],
      `NullableHeaders { 'content-type': null }`,
    ],
    [
      'matches names without regard to case, the later spelling winning in one object',
      [{ cookie: 'name1=value1', Cookie: 'name2=value2' }],
      `NullableHeaders { 'cookie': 'name2=value2' }`,
    ],
    [
      'skips an undefined value in the same object',
      [{ cookie: 'name1=value1', Cookie: undefined }],
      `NullableHeaders { 'cookie': 'name1=value1' }`,
    ],
    [
      'joins the values of a cookie array with a semicolon',
      [{ cookie: ['name1=value1', 'name2=value2'] }],
      `NullableHeaders { 'cookie': 'name1=value1; name2=value2' }`,
    ],
    [
      'joins the values of any other array with a comma',
      [{ 'x-foo': ['name1=value1', 'name2=value2'] }],
      `NullableHeaders { 'x-foo': 'name1=value1, name2=value2' }`,
    ],
    [
      'appends the repeated names of a list of tuples',
      [
        [
          ['cookie', 'name1=value1'],
          ['cookie', 'name2=value2'],
          ['Cookie', 'name3=value3'],
        ],
      ],
      `NullableHeaders { 'cookie': 'name1=value1; name2=value2; name3=value3' }`,
    ],
    ['gives no headers for undefined', [undefined], 'NullableHeaders { }'],
    ['gives no headers for null', [null], 'NullableHeaders { }'],
  ];

  for (const [title, input, expected] of cases) {
    test(title, () => {
      expect(describeNullableHeaders(buildHeaders(input))).toEqual(expected);
    });
  }
});
