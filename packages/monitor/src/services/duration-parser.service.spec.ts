import { describe, expect, it } from 'vitest';

import { DurationParserService } from './duration-parser.service.js';

const parser = new DurationParserService();

describe('DurationParserService', () => {
  it.each([
    ['1m', 60_000],
    ['5m', 300_000],
    ['2h', 7_200_000],
    ['1d', 86_400_000],
    ['2s', 2000],
  ])('reads %s as %i ms', (text, ms) => {
    expect(parser.parse(text)).toBe(ms);
  });

  it.each(['', '5', 'm', '1.5m', '-1m', '1w', ' 1m', '1m '])('refuses %j', (text) => {
    expect(parser.parse(text)).toBeNull();
  });
});
