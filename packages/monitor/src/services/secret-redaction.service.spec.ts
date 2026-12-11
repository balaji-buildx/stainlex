import { describe, expect, it } from 'vitest';

import { SecretSentinelScanner } from '../test-support/secret-sentinel.spec-support.js';
import { SecretRedactionService } from './secret-redaction.service.js';

const service = new SecretRedactionService();
const sentinels = new SecretSentinelScanner();

describe('SecretRedactionService', () => {
  it('redacts an env value echoed in the response excerpt', () => {
    const [key] = sentinels.values;
    const set = service.buildRedactionSet({ API_KEY: key ?? '' }, ['API_KEY']);
    const excerpt = service.redact(`{"echo":"${key}","again":"${key}"}`, set);
    expect(excerpt).toBe('{"echo":"{{env.API_KEY}}","again":"{{env.API_KEY}}"}');
    expect(sentinels.scanTexts([excerpt])).toEqual([]);
  });

  it('redacts the longer of two overlapping secrets first', () => {
    const set = service.buildRedactionSet({ SHORT: 'abcd', LONG: 'abcd-efgh' }, ['SHORT', 'LONG']);
    expect(set.secrets.map((secret) => secret.name)).toEqual(['LONG', 'SHORT']);
    expect(service.redact('x abcd-efgh y abcd', set)).toBe('x {{env.LONG}} y {{env.SHORT}}');
  });

  it('leaves a three-character value unredacted', () => {
    const set = service.buildRedactionSet({ TINY: 'abc', OK: 'abcd' }, ['TINY', 'OK', 'MISSING']);
    expect(set.secrets).toEqual([{ name: 'OK', value: 'abcd' }]);
    expect(service.redact('abc abcd', set)).toBe('abc {{env.OK}}');
  });

  it('renders Authorization and Cookie values as [redacted]', () => {
    const set = service.buildRedactionSet({ API_KEY: 'sk_live_SENTINEL_1' }, ['API_KEY']);
    const rendered = service.renderHeaders(
      {
        AUTHORIZATION: 'Bearer sk_live_SENTINEL_1',
        cookie: 'a=b',
        'Set-Cookie': 'c=d',
        'X-Key': 'sk_live_SENTINEL_1',
      },
      set,
    );
    expect(rendered).toEqual({
      AUTHORIZATION: '[redacted]',
      cookie: '[redacted]',
      'Set-Cookie': '[redacted]',
      'X-Key': '{{env.API_KEY}}',
    });
  });
});
