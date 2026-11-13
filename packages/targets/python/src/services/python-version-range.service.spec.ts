import { describe, expect, it } from 'vitest';

import { PythonVersionRangeService } from './python-version-range.service.js';

describe('PythonVersionRangeService', () => {
  const service = new PythonVersionRangeService();

  it('lists every observed minor version (3.9 to 3.14) for the default range', () => {
    expect(service.listSupportedMinors('>= 3.9')).toEqual([9, 10, 11, 12, 13, 14]);
  });

  it.each([
    ['>=3.10', [10, 11, 12, 13, 14]],
    ['>= 3.11, < 3.14', [11, 12, 13]],
    ['> 3.9', [10, 11, 12, 13, 14]],
    ['<= 3.11', [9, 10, 11]],
    ['>=3.10.4', [10, 11, 12, 13, 14]],
  ])('reads %s as the minors %j', (range, minors) => {
    expect(service.listSupportedMinors(range)).toEqual(minors);
  });

  it('leaves a clause it cannot read out of the filter, so every version stays', () => {
    expect(service.listSupportedMinors('~= 3.9')).toEqual([9, 10, 11, 12, 13, 14]);
  });

  it('falls back to the lowest observed minor for a range no observed version satisfies', () => {
    expect(service.findLowestMinor('>= 3.20')).toBe(9);
    expect(service.findLowestMinor('>=3.10')).toBe(10);
  });
});
