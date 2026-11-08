import { KeyPathService } from '@stainlex/config';
import { describe, expect, it } from 'vitest';

import { DurationService } from './duration.service.js';

const durationService = new DurationService(new KeyPathService());

describe('DurationService.parseDurationMs (F12, M2a task 28)', () => {
  it('PT60S is 60000, PT1M30.5S is 90500, and P1Y is invalid', () => {
    expect(durationService.parseDurationMs('PT60S')).toBe(60000);
    expect(durationService.parseDurationMs('PT1M30.5S')).toBe(90500);
    expect(durationService.parseDurationMs('P1Y')).toBeNull();
  });

  it('a non-negative integer is milliseconds', () => {
    expect(durationService.parseDurationMs(0)).toBe(0);
    expect(durationService.parseDurationMs(2000)).toBe(2000);
  });

  it('a negative or fractional number is invalid', () => {
    expect(durationService.parseDurationMs(-5)).toBeNull();
    expect(durationService.parseDurationMs(1.5)).toBeNull();
  });

  it('days, hours, minutes and seconds add up: P1DT2H3M4S, PT10M', () => {
    expect(durationService.parseDurationMs('P1DT2H3M4S')).toBe(93_784_000);
    expect(durationService.parseDurationMs('PT10M')).toBe(600_000);
    expect(durationService.parseDurationMs('P2D')).toBe(172_800_000);
  });

  it('months, weeks, an empty duration, a bare T and any other text are invalid', () => {
    for (const value of ['P1M', 'P2W', 'P', 'PT', 'P1DT', 'soon', '60000', 'pt60s', 'PT1.5M']) {
      expect(durationService.parseDurationMs(value)).toBeNull();
    }
  });
});
