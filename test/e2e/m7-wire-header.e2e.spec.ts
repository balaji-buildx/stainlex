import {
  type IParityDifference,
  type IRecordedRequest,
  ParityCheckKind,
  WireComparisonService,
} from '@stainlex/migrate';
import { describe, expect, it } from 'vitest';

import { getPlatformHeaders } from '../../packages/targets/typescript/runtime/src/internal/detect-platform.js';

/**
 * Output parity §8, criterion 3 ("a header change is caught"), against check 3, the wire recording
 * (§5): `WireComparisonService` compares what a baseline SDK sent with what the new SDK sent, header by
 * header, and masks only §5's normalisations (package and runtime versions, the user agent's
 * version, idempotency UUIDs, multipart boundaries). `X-Stainless-Lang` is not among them.
 *
 * - TypeScript's headers are the real ones the shipped runtime sends (`getPlatformHeaders`).
 * - Python's and Go's `X-Stainless-Lang` tokens are `python`
 *   (`python-method-test.service.ts`, from `O ...test_agency.py:27-36`) and `go`
 *   (`go-runtime-provenance.constant.ts`, from `H internal/requestconfig/requestconfig.go:71`).
 */

/** The idempotency header of the scripted recordings; none of them sends one. */
const idempotencyHeader = 'idempotency-key';

/** The `X-Stainless-Lang` token of each language criterion 3 spans, lower-cased header name first. */
const languageTokens: Readonly<Record<string, string>> = {
  typescript: getPlatformHeaders()['X-Stainless-Lang'],
  python: 'python',
  go: 'go',
};

/**
 * Builds one request as a baseline SDK of a language sends it.
 *
 * @param language - the language, a key of `languageTokens`.
 * @returns the recorded request.
 */
function sendFromBaseline(language: string): IRecordedRequest {
  return {
    method: 'POST',
    path: '/v1/records',
    query: '',
    body: { name: 'first' },
    headers: {
      'content-type': 'application/json',
      'x-stainless-lang': languageTokens[language] ?? '',
      'x-stainless-package-version': '1.0.0',
    },
  };
}

/**
 * Compares a baseline's request with the new SDK's, which differs only in its headers.
 *
 * @param baseline - the baseline SDK's request.
 * @param headers - the new SDK's headers.
 * @returns the wire differences.
 */
function compareWithHeaders(
  baseline: IRecordedRequest,
  headers: Readonly<Record<string, string>>,
): IParityDifference[] {
  return new WireComparisonService().compare({
    baseline: [baseline],
    head: [{ ...baseline, headers }],
    idempotencyHeader,
  });
}

describe('output parity criterion 3: a header change is caught by check 3', () => {
  it('reads the TypeScript runtime sending X-Stainless-Lang as js', () => {
    expect(languageTokens.typescript).toBe('js');
  });

  it.each(['typescript', 'python', 'go'])(
    'reports X-Stainless-Lang removed from the new %s SDK as exactly one wire difference',
    (language) => {
      const baseline = sendFromBaseline(language);
      const { 'x-stainless-lang': removed, ...headers } = baseline.headers;

      expect(removed).toBe(languageTokens[language]);
      expect(compareWithHeaders(baseline, headers)).toEqual([
        {
          check: ParityCheckKind.wire,
          subject: 'POST /v1/records',
          detail: `the x-stainless-lang header is \`${removed ?? ''}\` from the baseline SDK and absent from the new SDK`,
        },
      ]);
    },
  );

  it.each(['typescript', 'python', 'go'])(
    'reports a header the new %s SDK adds, and a changed X-Stainless-Lang value, one difference each',
    (language) => {
      const baseline = sendFromBaseline(language);

      expect(
        compareWithHeaders(baseline, { ...baseline.headers, 'x-stainless-extra': 'required' }),
      ).toEqual([
        {
          check: ParityCheckKind.wire,
          subject: 'POST /v1/records',
          detail:
            'the x-stainless-extra header is absent from the baseline SDK and `required` from the new SDK',
        },
      ]);
      expect(
        compareWithHeaders(baseline, { ...baseline.headers, 'x-stainless-lang': 'other' }),
      ).toEqual([
        {
          check: ParityCheckKind.wire,
          subject: 'POST /v1/records',
          detail: `the x-stainless-lang header is \`${languageTokens[language] ?? ''}\` from the baseline SDK and \`other\` from the new SDK`,
        },
      ]);
    },
  );

  it('shows no difference when only a §5-normalised header differs', () => {
    const baseline = sendFromBaseline('typescript');

    expect(
      compareWithHeaders(baseline, { ...baseline.headers, 'x-stainless-package-version': '9.9.9' }),
    ).toEqual([]);
  });
});
