import { describe, expect, it } from 'vitest';

import { fromBase64, toBase64 } from './base64';

describe('toBase64', () => {
  it('encodes ASCII credentials: u:p is dTpw', () => {
    expect(toBase64('u:p')).toBe('dTpw');
  });

  it('encodes a non-Latin-1 character from its UTF-8 bytes: é is w6k=', () => {
    expect(toBase64('é')).toBe('w6k=');
  });

  it('hypeman-ts-22f83f9d H1: encodes bytes as they are, and nothing as the empty text', () => {
    expect(toBase64(new Uint8Array([226, 156, 147]))).toBe('4pyT');
    expect(toBase64(undefined)).toBe('');
    expect(toBase64(null)).toBe('');
  });
});

describe('fromBase64', () => {
  it('hypeman-ts-22f83f9d H1: decodes base64 into its bytes', () => {
    expect(fromBase64('4pyT')).toEqual(new Uint8Array([226, 156, 147]));
    expect(fromBase64('')).toEqual(new Uint8Array([]));
  });
});
