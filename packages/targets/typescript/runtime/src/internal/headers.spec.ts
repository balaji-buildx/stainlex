import { describe, expect, it } from 'vitest';

import { buildHeaders } from './headers';

describe('buildHeaders', () => {
  it('removes a header a later set nulls, and records its lowercase name in nulls', () => {
    const built = buildHeaders([{ a: '1' }, { A: null }]);

    expect(built.values.has('a')).toBe(false);
    expect([...built.nulls]).toEqual(['a']);
  });

  it('keeps the nulls of a NullableHeaders passed back in', () => {
    const first = buildHeaders([{ a: '1' }, { a: null }]);

    const second = buildHeaders([{ b: '2' }, first]);

    expect([...second.nulls]).toEqual(['a']);
    expect(second.values.get('b')).toBe('2');
  });

  it('appends the rows of a tuple list that share a name', () => {
    const built = buildHeaders([
      [
        ['x', '1'],
        ['x', '2'],
      ],
    ]);

    expect(built.values.get('x')).toBe('1, 2');
  });

  it('replaces an earlier value of a name, matched case-insensitively', () => {
    const built = buildHeaders([{ Accept: 'a' }, { accept: 'b' }]);

    expect(built.values.get('Accept')).toBe('b');
  });

  it('leaves a header as it was when a later value is undefined, and clears a null from nulls on re-set', () => {
    const built = buildHeaders([{ a: null }, { a: '1' }, { a: undefined }]);

    expect(built.values.get('a')).toBe('1');
    expect(built.nulls.size).toBe(0);
  });
});
