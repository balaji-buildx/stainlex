import { afterEach, describe, expect, it, vi } from 'vitest';

import { uuid4 } from './uuid';

/** An RFC 4122 version 4 UUID: version nibble 4, variant 8, 9, a or b. */
const uuid4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('uuid4', () => {
  it('returns crypto.randomUUID() when the runtime has it', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '00000000-0000-4000-8000-000000000000' });

    expect(uuid4()).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('builds a v4 UUID from crypto.getRandomValues when randomUUID is missing', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array): Uint8Array => bytes.fill(0xff),
    });

    expect(uuid4()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });

  it('builds a v4 UUID from Math.random when there is no crypto', () => {
    vi.stubGlobal('crypto', undefined);
    vi.spyOn(Math, 'random').mockReturnValue(0);

    expect(uuid4()).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('gives a fresh v4 UUID on each call with the real crypto', () => {
    const first = uuid4();

    expect(first).toMatch(uuid4Pattern);
    expect(uuid4()).not.toBe(first);
  });
});
