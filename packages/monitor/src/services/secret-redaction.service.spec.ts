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

  it('redacts a secret echoed URL-encoded', () => {
    const set = service.buildRedactionSet({ TOKEN: 'sk_live_SENTINEL_a+b/c=' }, ['TOKEN']);
    const echoed = `?token=${encodeURIComponent('sk_live_SENTINEL_a+b/c=')}`;
    expect(echoed).toContain('%2B');
    expect(service.redact(echoed, set)).toBe('?token={{env.TOKEN}}');
  });

  it('redacts a secret echoed JSON-escaped', () => {
    const value = 'sk_live_SENTINEL_q"u\\o/te';
    const set = service.buildRedactionSet({ TOKEN: value }, ['TOKEN']);
    const body = JSON.stringify({ echo: value });
    expect(body).not.toContain(value);
    expect(service.redact(body, set)).toBe('{"echo":"{{env.TOKEN}}"}');
    expect(
      service.redact(`"${JSON.stringify(value).slice(1, -1).replaceAll('/', '\\/')}"`, set),
    ).toBe('"{{env.TOKEN}}"');
  });

  it('never rewrites an inserted placeholder', () => {
    const set = service.buildRedactionSet({ LONGKEY: 'abcdefgh', PART: 'env.L' }, [
      'LONGKEY',
      'PART',
    ]);
    expect(service.redact('abcdefgh env.L', set)).toBe('{{env.LONGKEY}} {{env.PART}}');
  });
});
