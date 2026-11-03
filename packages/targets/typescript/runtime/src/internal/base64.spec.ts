import { describe, expect, it } from 'vitest';

import { toBase64 } from './base64';

describe('toBase64', () => {
  it('encodes ASCII credentials: u:p is dTpw', () => {
    expect(toBase64('u:p')).toBe('dTpw');
  });

  it('encodes a non-Latin-1 character from its UTF-8 bytes: é is w6k=', () => {
    expect(toBase64('é')).toBe('w6k=');
  });
});
