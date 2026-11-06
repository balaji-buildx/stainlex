import { describe, expect, it } from 'vitest';

import { isReconnectCloseCode } from './close-codes';

describe('isReconnectCloseCode', () => {
  it.each([1001, 1005, 1006, 1011, 1012, 1013, 1015])('reconnects after %i', (code) => {
    expect(isReconnectCloseCode(code)).toBe(true);
  });

  it.each([1000, 1002, 1003, 1004, 1007, 1008, 1009, 1010, 1014, 3000, 4000])(
    'does not reconnect after %i',
    (code) => {
      expect(isReconnectCloseCode(code)).toBe(false);
    },
  );
});
