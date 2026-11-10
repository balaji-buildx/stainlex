import { describe, expect, it } from 'vitest';

import { concatBytes, decodeUTF8, encodeUTF8 } from './bytes';

describe('concatBytes', () => {
  it('joins the buffers in order', () => {
    expect(concatBytes([new Uint8Array([1, 2]), new Uint8Array(), new Uint8Array([3])])).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it('gives an empty buffer for no buffers', () => {
    expect(concatBytes([])).toEqual(new Uint8Array());
  });
});

describe('encodeUTF8 and decodeUTF8', () => {
  it('round-trip text through its UTF-8 bytes', () => {
    const bytes = encodeUTF8('héllo ✓');

    expect(bytes).toEqual(new Uint8Array([104, 195, 169, 108, 108, 111, 32, 226, 156, 147]));
    expect(decodeUTF8(bytes)).toBe('héllo ✓');
  });
});
