import { defaultGoToolchain } from '@stainlex/target-go';
import { describe, expect, it } from 'vitest';

import { resolveGoToolchain } from './go-toolchain.constant.js';

describe('resolveGoToolchain (M5 task 461)', () => {
  it('compiles the Go conformance driver on the local go when GOTOOLCHAIN is unset or empty', () => {
    expect(resolveGoToolchain({})).toBe(defaultGoToolchain);
    expect(resolveGoToolchain({ GOTOOLCHAIN: '' })).toBe('local');
  });

  it('honours a GOTOOLCHAIN that is set, as a check:matrix cell sets it', () => {
    expect(resolveGoToolchain({ GOTOOLCHAIN: 'go1.22.12' })).toBe('go1.22.12');
  });
});
