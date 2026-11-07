import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { selectHelpersBody } from './select-helpers-body.constant.js';

/** The runtime client base, whose stand-in `#selectHelpers` holds the same selection. */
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
 * Extracts the runtime's `#selectHelpers` statements after its table of schemes, up to its throw.
 *
 * @param source - the runtime `client-base.ts`.
 * @returns the statements, as written.
 */
function extractRuntimeSelection(source: string): string {
  const member = source.slice(source.indexOf('#selectHelpers(opts: FinalRequestOptions)'));
  const start = member.indexOf('const security = opts.__security;');
  const end = member.indexOf('throw new Errors.');
  if (start === -1 || end === -1 || end < start) {
    throw new Error('the runtime #selectHelpers was not found in client-base.ts');
  }
  return member.slice(start, end);
}

describe('selectHelpersBody', () => {
  it("matches the runtime stand-in's #selectHelpers, whitespace-normalised (review I1)", () => {
    expect(normaliseWhitespace(selectHelpersBody)).toBe(
      normaliseWhitespace(extractRuntimeSelection(clientBaseSource)),
    );
  });
});
