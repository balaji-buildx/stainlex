import { describe, expect, it } from 'vitest';

import { replaceOnce } from './replace-once.mjs';

describe('replaceOnce', () => {
  it('replaces a needle that occurs once', () => {
    expect(replaceOnce('a: 1\nb: 2\n', 'b: 2', 'b: 3')).toBe('a: 1\nb: 3\n');
  });

  it('throws when the needle is missing, so a stale patch cannot test the unpatched fixture', () => {
    expect(() => replaceOnce('a: 1\n', 'b: 2', 'b: 3')).toThrow(/does not apply/);
  });

  it('throws when the needle occurs twice', () => {
    expect(() => replaceOnce('a: 1\na: 1\n', 'a: 1', 'a: 2')).toThrow(/ambiguous/);
  });
});
