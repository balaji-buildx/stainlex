import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  replayedCallsField,
  replayWithFreshTokenCode,
  tokenInvalidatorsField,
  tokenReplayBranch,
} from './token-replay-code.constant.js';

/** The runtime client base, whose stand-in holds the same OAuth2 replay code. */
const clientBaseSource = readFileSync(
  new URL('../../runtime/src/client-base.ts', import.meta.url),
  'utf8',
);

/**
 * Removes every run of whitespace, and the trailing comma Prettier adds when it wraps a call, so
 * formatting alone never reads as drift.
 */
function normaliseWhitespace(code: string): string {
  return code.replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '');
}

/**
 * Extracts the text from a start marker up to and including an end marker, after the start.
 *
 * @param source - the runtime `client-base.ts`.
 * @param start - where the text starts.
 * @param end - the text that ends it.
 * @returns the text, as written.
 */
function extractBetween(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  if (from === -1 || to === -1) {
    throw new Error(`${start} was not found in client-base.ts`);
  }
  return source.slice(from, to + end.length);
}

/**
 * Extracts the body of one block slot of the template, between its markers.
 *
 * @param source - the runtime `client-base.ts`.
 * @param slot - the slot's name.
 * @returns the body, as written.
 */
function extractSlotBody(source: string, slot: string): string {
  const marker = `// @stainlex-slot ${slot}\n`;
  const body = extractBetween(source, marker, '// @stainlex-slot-end');
  return body.slice(marker.length, -'// @stainlex-slot-end'.length);
}

describe('the OAuth2 token replay code the writer writes (task 45 review I1)', () => {
  it("matches the runtime stand-in's replayWithFreshToken, whitespace-normalised", () => {
    expect(normaliseWhitespace(replayWithFreshTokenCode)).toBe(
      normaliseWhitespace(
        extractBetween(
          clientBaseSource,
          'private async replayWithFreshToken(',
          'return this.makeRequest(options, retriesRemaining);\n  }',
        ),
      ),
    );
  });

  it("matches the runtime stand-in's authReplay slot, whitespace-normalised", () => {
    expect(normaliseWhitespace(tokenReplayBranch)).toBe(
      normaliseWhitespace(extractSlotBody(clientBaseSource, 'authReplay')),
    );
  });

  it("matches the runtime stand-in's #tokenInvalidators and #replayedCalls declarations", () => {
    const fields = normaliseWhitespace(extractSlotBody(clientBaseSource, 'authFields'));

    expect(fields).toContain(normaliseWhitespace(tokenInvalidatorsField));
    expect(fields).toContain(normaliseWhitespace(replayedCallsField));
  });
});
