import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { InputHashService } from './input-hash.service.js';

describe('InputHashService', () => {
  const service = new InputHashService();

  it('md5Hex of a BOM-prefixed file equals md5 of its raw bytes', () => {
    const rawBytes = new Uint8Array([
      0xef,
      0xbb,
      0xbf,
      ...new TextEncoder().encode('openapi: 3.0.3\n'),
    ]);

    expect(service.md5Hex(rawBytes)).toBe(createHash('md5').update(rawBytes).digest('hex'));
    expect(service.md5Hex(rawBytes)).not.toBe(service.md5Hex(rawBytes.subarray(3)));
  });

  it('gives 32 lowercase hex characters', () => {
    expect(service.md5Hex(new Uint8Array())).toBe('d41d8cd98f00b204e9800998ecf8427e');
  });
});
