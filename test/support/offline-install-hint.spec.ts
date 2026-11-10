import { describe, expect, it } from 'vitest';

import { seedCommand, withOfflineSeedHint } from './offline-install-hint.mjs';

describe('withOfflineSeedHint', () => {
  it.each(['ERR_PNPM_NO_OFFLINE_META', 'ERR_PNPM_NO_OFFLINE_TARBALL'])(
    'heads the output with a hint naming the seed step on %s',
    (code) => {
      const output = `${code}  Failed to resolve jest@29.7.0 in package mirror`;
      const hinted = withOfflineSeedHint(output);
      expect(hinted).toContain(seedCommand);
      expect(hinted).toContain('PRECONDITION');
      expect(hinted.endsWith(output)).toBe(true);
    },
  );

  it('leaves any other failure as pnpm printed it', () => {
    const output = 'ERR_PNPM_FETCH_404  GET https://registry.npmjs.org/nope: Not Found';
    expect(withOfflineSeedHint(output)).toBe(output);
  });
});
