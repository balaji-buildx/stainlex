import { describe, expect, it } from 'vitest';

import { PatternFailure } from '../enums/pattern-failure.enum.js';
import { PatternCharacterService } from './pattern-character.service.js';
import { PatternValueService } from './pattern-value.service.js';

const service = new PatternValueService(new PatternCharacterService());

describe('PatternValueService', () => {
  it('writes AAA-0000 for ^[A-Z]{3}-\\d{4}$: the first member of each class, each quantifier at its minimum', () => {
    expect(service.generate('^[A-Z]{3}-\\d{4}$', null, null)).toBe('AAA-0000');
  });

  it('writes a value of the same shape that is still 8 long when the pattern is already 8 long', () => {
    expect(service.generate('^[A-Z]{3}-\\d{4}$', 8, null)).toBe('AAA-0000');
  });

  it('raises the first unbounded quantifier until the minimum length holds', () => {
    expect(service.generate('^[a-z]+$', 8, null)).toBe('aaaaaaaa');
    expect(service.generate('^id-\\d*$', 6, null)).toBe('id-000');
  });

  it('raises a bounded quantifier toward its maximum when no unbounded one can reach the minimum length', () => {
    expect(service.generate('^[a-z]{1,5}$', 3, null)).toBe('aaa');
    expect(service.generate('^[a-z0-9_-]{1,16}$', 3, null)).toBe('aaa');
    expect(service.generate('^[a-z]{1,5}$', 6, null)).toBeNull();
    expect(service.generate('^a{1,2}b{1,2}$', 4, null)).toBe('aabb');
  });

  it('never writes an empty value for a pattern that can match more, so a path parameter is not empty (T9)', () => {
    expect(service.generate('^[^,&]*$', null, null)).toBe(' ');
    expect(service.generate('^[a-z]{0,3}$', null, null)).toBe('a');
    expect(service.generate('^[a-z]*$', null, 0)).toBe('');
    expect(service.generate('^$', null, null)).toBe('');
    // The walk takes the first alternative, so an empty first alternative stays empty.
    expect(service.generate('^(|[a-z]+)$', null, null)).toBe('');
  });

  it('says whether a text matches the pattern and the lengths (T9)', () => {
    expect(service.accepts('^[^,&]*$', 'tag', null, null)).toBe(true);
    expect(service.accepts('^[^,&]*$', 'a,b', null, null)).toBe(false);
    expect(service.accepts('^[a-z]+$', 'slug', 8, null)).toBe(false);
    expect(service.accepts('^[a-z]+$', 'slug', null, 3)).toBe(false);
    expect(service.accepts('(', 'x', null, null)).toBe(false);
  });

  it('takes the first alternative, and a group as its first alternative', () => {
    expect(service.generate('^(cat|dog)-(?:x|y)$', null, null)).toBe('cat-x');
  });

  it('takes the first printable ASCII character outside a negated class', () => {
    expect(service.generate('^[^a-z ]$', null, null)).toBe('!');
    expect(service.generate('^\\D\\W$', null, null)).toBe('  ');
  });

  it('writes escapes: a literal dot, a hex escape, a word boundary and a named group', () => {
    expect(service.generate('^v\\d\\.\\x41(?<tail>\\u0042)\\b$', null, null)).toBe('v0.AB');
  });

  it('takes a range from a hex-escaped start and a trailing hyphen as a member', () => {
    expect(service.generate('^[\\x41-\\x5a]$', null, null)).toBe('A');
    expect(service.generate('^[+-]$', null, null)).toBe('+');
  });

  it('gives null for a lookahead and a lookbehind, which no walk satisfies', () => {
    expect(service.generate('^(?=.*\\d)[a-z0-9]+$', null, null)).toBeNull();
    expect(service.generate('(?<=a)b', null, null)).toBeNull();
  });

  it('writes a back-reference as the text of the group it names, numbered or named (task 500)', () => {
    expect(service.generate('^(a)\\1$', null, null)).toBe('aa');
    expect(service.generate('^([a-c]{2})-\\1$', null, null)).toBe('aa-aa');
    expect(service.generate('^(?<tag>x|y)\\k<tag>$', null, null)).toBe('xx');
    expect(service.generate('^((a)b)\\2\\1$', null, null)).toBe('abaab');
  });

  it('writes a back-reference to a group written no times as nothing (task 500)', () => {
    expect(service.generate('^x(a)?\\1$', null, null)).toBe('x');
    expect(service.generate('^x(a)*\\1$', null, null)).toBe('x');
  });

  it('writes the same value every time for the same pattern and lengths', () => {
    const patterns = ['^(?<tag>x|y)\\k<tag>$', '^\\p{Lu}\\p{Nd}+$', '^[^\\p{L}]{2}$', '^(a)\\1+$'];

    for (const pattern of patterns) {
      expect(service.generate(pattern, 4, null)).toBe(service.generate(pattern, 4, null));
    }
  });

  it('gives null for a back-reference to a group that does not exist', () => {
    expect(service.generate('^(a)\\2$', null, null)).toBeNull();
    expect(service.generate('^\\k<missing>$', null, null)).toBeNull();
  });

  it('writes a Unicode property as its first matching character, a negation as the first outside it (task 500)', () => {
    expect(service.generate('^\\p{L}+$', null, null)).toBe('A');
    expect(service.generate('^\\p{Nd}\\p{Lu}$', null, null)).toBe('0A');
    expect(service.generate('^[\\p{Ll}\\d]$', null, null)).toBe('a');
    expect(service.generate('^\\P{L}$', null, null)).toBe(' ');
    expect(service.generate('^[^\\p{L}]$', null, null)).toBe(' ');
    expect(service.generate('^[^\\P{L}]$', null, null)).toBe('A');
    expect(service.generate('^\\p{Script=Greek}$', null, null)).toBe('Ͱ');
  });

  it('gives null for a Unicode property that does not exist', () => {
    expect(service.generate('^\\p{NotAProperty}$', null, null)).toBeNull();
  });

  it('gives null for a pattern that is not a valid regular expression', () => {
    expect(service.generate('^(unclosed', null, null)).toBeNull();
  });

  it('gives null when the shortest value is above the maximum length or no quantifier can reach the minimum', () => {
    expect(service.generate('^[a-z]{5}$', null, 3)).toBeNull();
    expect(service.generate('^[a-z]{3}$', 5, null)).toBeNull();
  });

  it('does not let an alternative it drops refuse the pattern or spend the raise', () => {
    expect(service.generate('^(?:a+|(?=b)b*)$', 3, null)).toBe('aaa');
  });

  it('never gives a value that fails the pattern', () => {
    const patterns = [
      '^[A-Z]{3}-\\d{4}$',
      '^[a-z]+@[a-z]+\\.com$',
      '^(?:\\+44|0)\\d{10}$',
      '^.{2,4}$',
    ];

    for (const pattern of patterns) {
      expect(new RegExp(pattern, 'u').test(service.generate(pattern, null, null) ?? '')).toBe(true);
    }
  });

  it('raises a quantifier inside an optional group so the minimum length is reached', () => {
    expect(service.generate(String.raw`^[a-z0-9]([a-z0-9\-]*[a-z0-9])?$`, 3, 63)).toBe('aaa');
    expect(service.generate('^x(?:y+)?$', 3, null)).toBe('xyy');
    expect(service.generate('^(?:ab)?$', null, null)).toBe('ab');
  });

  it('names why no value is derived', () => {
    expect(service.explainFailure('^(?=a)a$', null, null)).toBe(PatternFailure.unwritableConstruct);
    expect(service.explainFailure('^[a-z]{3}$', 5, null)).toBe(PatternFailure.unreachedLength);
    expect(service.explainFailure('^[a-z]{3}$', null, 2)).toBe(PatternFailure.unreachedLength);
    expect(service.generate('^a\\bb$', null, null)).toBeNull();
    expect(service.explainFailure('^a\\bb$', null, null)).toBe(PatternFailure.valueRejected);
  });
});
