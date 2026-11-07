import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { IWebhookSigning } from './interfaces/i-webhook-signing';
import { computeWebhookSignature, signWebhook } from './webhook-signer';

/** One vendored Standard Webhooks vector (task 80's file, from the task 60 evidence). */
interface IVendoredVector {
  secret: string;
  id: string;
  timestamp: number;
  payload: string;
  signature: string;
}

/** The vendored vectors file. */
interface IVendoredVectors {
  vectors: IVendoredVector[];
}

/** The vendored vectors, read from the repository's test fixtures. */
const vendored = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL(
        '../../../../../test/fixtures/target-typescript/webhooks/vendor/standard-webhooks-vectors.json',
        import.meta.url,
      ),
    ),
    'utf8',
  ),
) as IVendoredVectors;

/** The driver's clock in these tests: 2026-01-01T00:00:00.400Z, so the seconds round down. */
const nowMs = 1_767_225_600_400;
/** {@link nowMs} in whole seconds. */
const nowSeconds = 1_767_225_600;

/**
 * A directive signed once with `valid`.
 *
 * @param overrides - fields that replace the defaults.
 * @returns the directive.
 */
function signingOf(overrides: Partial<IWebhookSigning> = {}): IWebhookSigning {
  return {
    secret: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw',
    payload: '{"type":"card.created"}',
    timestampOffsetSeconds: 0,
    signatures: ['valid'],
    ...overrides,
  };
}

describe('the webhook signer', () => {
  it('the signer reproduces the Standard Webhooks vector from task 60 at its own timestamp', () => {
    expect(vendored.vectors.length).toBeGreaterThan(0);
    for (const vector of vendored.vectors) {
      const signature = computeWebhookSignature(
        vector.secret,
        vector.id,
        vector.timestamp,
        vector.payload,
      );

      expect(`v1,${signature}`).toBe(vector.signature);
    }
  });

  it('two signatures valid and stale give "v1,a v1,b"', () => {
    const signing = signingOf({ timestampOffsetSeconds: -299, signatures: ['valid', 'stale'] });
    const timestamp = nowSeconds - 299;
    const valid = computeWebhookSignature(
      signing.secret,
      'msg_conformance',
      timestamp,
      signing.payload,
    );
    const stale = computeWebhookSignature(
      signing.secret,
      'msg_conformance',
      timestamp - 1,
      signing.payload,
    );

    expect(signWebhook(signing, nowMs)).toEqual({
      body: signing.payload,
      headers: {
        'webhook-id': 'msg_conformance',
        'webhook-timestamp': String(timestamp),
        'webhook-signature': `v1,${valid} v1,${stale}`,
      },
    });
    expect(valid).not.toBe(stale);
  });

  it('alterBodyAfterSigning changes one byte', () => {
    const signing = signingOf({ alterBodyAfterSigning: true });
    const signed = signWebhook(signing, nowMs);
    if (typeof signed === 'string') {
      return expect.unreachable(signed);
    }
    const sent = Buffer.from(signed.body);
    const original = Buffer.from(signing.payload);
    const changedBytes = [...sent].filter((byte, index) => byte !== original[index]);

    expect(sent).toHaveLength(original.length);
    expect(changedBytes).toHaveLength(1);
    expect(signed.headers['webhook-signature']).toBe(
      `v1,${computeWebhookSignature(signing.secret, 'msg_conformance', nowSeconds, signing.payload)}`,
    );
  });

  it('a key without whsec_ is used as its UTF-8 bytes, and wrongKey signs with another key (extra)', () => {
    const raw = computeWebhookSignature('clé-raw', 'msg_conformance', nowSeconds, '{}');
    const signed = signWebhook(
      signingOf({ secret: 'clé-raw', payload: '{}', signatures: ['valid', 'wrongKey'] }),
      nowMs,
    );
    if (typeof signed === 'string') {
      return expect.unreachable(signed);
    }
    const [valid, wrongKey] = (signed.headers['webhook-signature'] ?? '').split(' ');

    expect(valid).toBe(`v1,${raw}`);
    expect(wrongKey).toMatch(/^v1,[A-Za-z0-9+/]{43}=$/);
    expect(wrongKey).not.toBe(valid);
  });

  it('omitHeaders drops the named headers (extra)', () => {
    const signed = signWebhook(
      signingOf({ omitHeaders: ['webhook-id', 'webhook-signature'] }),
      nowMs,
    );

    expect(signed).toEqual({
      body: '{"type":"card.created"}',
      headers: { 'webhook-timestamp': String(nowSeconds) },
    });
  });

  it('an unknown signature kind is a fault (extra)', () => {
    expect(signWebhook(signingOf({ signatures: ['forged'] }), nowMs)).toBe(
      "webhook signature 'forged' is not valid, stale or wrongKey",
    );
  });
});
