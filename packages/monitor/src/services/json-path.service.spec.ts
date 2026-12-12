import { describe, expect, it } from 'vitest';

import { JsonPathUnsupportedException } from '../exceptions/json-path-unsupported.exception.js';
import { JsonPathService } from './json-path.service.js';

const jsonPath = new JsonPathService();

describe('JsonPathService', () => {
  it('refuses $..id with JsonPathUnsupported', () => {
    expect(() => jsonPath.parse('$..id')).toThrow(JsonPathUnsupportedException);
    expect(() => jsonPath.parse('$..id')).toThrow(/\$\.\.id/);
  });

  it.each(['$.a[*]', '$.a[?(@.b)]', '$[0:2]', 'a.b', '$.a b', "$['a", '$.a[1.5]', '$.'])(
    'refuses %s',
    (path) => {
      expect(() => jsonPath.parse(path)).toThrow(JsonPathUnsupportedException);
    },
  );

  it('reads $.data[-1].id', () => {
    const document = { data: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
    expect(jsonPath.read(jsonPath.parse('$.data[-1].id'), document)).toBe('c');
    expect(jsonPath.read(jsonPath.parse('$.data[0].id'), document)).toBe('a');
  });

  it('reads the root, quoted names and null', () => {
    const document = { 'a b': { n: null }, list: [1] };
    expect(jsonPath.read(jsonPath.parse('$'), document)).toBe(document);
    expect(jsonPath.read(jsonPath.parse("$['a b'].n"), document)).toBeNull();
    expect(jsonPath.read(jsonPath.parse('$["a b"]'), document)).toEqual({ n: null });
  });

  it('answers undefined for a missing member or an out-of-range index', () => {
    const document = { list: [1] };
    expect(jsonPath.read(jsonPath.parse('$.nope'), document)).toBeUndefined();
    expect(jsonPath.read(jsonPath.parse('$.list[3]'), document)).toBeUndefined();
    expect(jsonPath.read(jsonPath.parse('$.list[-2]'), document)).toBeUndefined();
    expect(jsonPath.read(jsonPath.parse('$.list.x'), document)).toBeUndefined();
  });
});
