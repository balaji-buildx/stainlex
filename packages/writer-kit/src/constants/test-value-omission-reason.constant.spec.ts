import { describe, expect, it } from 'vitest';

import { describeUndeclaredRequired, noFiniteValueReason } from '../index.js';

describe('the omission reasons writer-kit exports, so a target never copies their text (task 431)', () => {
  it('words a required name no property declares, the names joined in order', () => {
    expect(describeUndeclaredRequired(['token', 'ips'])).toBe(
      'an object whose required token, ips no property declares',
    );
  });

  it('words a property with no finite value', () => {
    expect(noFiniteValueReason).toBe(
      'a value with no finite value, such as a model that contains itself',
    );
  });
});
