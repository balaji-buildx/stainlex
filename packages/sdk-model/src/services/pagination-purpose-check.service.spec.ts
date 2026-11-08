import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** A cards API whose list method takes `after` and `limit` and returns `data` and `next_cursor`. */
const cardsSpec = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /cards:',
  '    get:',
  '      parameters:',
  '        - { name: limit, in: query, schema: { type: integer } }',
  '        - { name: after, in: query, schema: { type: string } }',
  '      responses:',
  '        "200":',
  '          description: A page of cards.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                properties:',
  '                  data: { type: array, items: { type: object } }',
  '                  next_cursor: { type: string }',
  'components: { schemas: {} }',
  '',
].join('\n');

/**
 * Builds a config whose `pagination` is one list item.
 *
 * @param scheme - the scheme's lines, indented as one item of `pagination`.
 * @returns the config.
 */
function cardsConfig(scheme: readonly string[]): string {
  return [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    'pagination:',
    ...scheme,
    'resources:',
    '  cards:',
    '    methods:',
    '      list_cards: get /cards',
    'targets:',
    '  typescript: { package_name: acme }',
    '',
  ].join('\n');
}

/**
 * Lists the pagination-purpose findings with where the config locates them.
 *
 * @param scheme - the scheme's lines.
 * @returns `[code, severity, key path, message]` entries, in report order.
 */
async function findPurposeFindings(
  scheme: readonly string[],
): Promise<Array<[string, string, string | undefined, string]>> {
  const { diagnostics } = await buildInlineSdkModel(cardsSpec, cardsConfig(scheme));
  return diagnostics
    .filter(({ code }) => /^(?:Pagination\/|Config\/NotYetHonoured)/.test(code))
    .map(({ code, severity, location, message }) => [
      code,
      severity,
      location.config?.keyPath,
      message,
    ]);
}

describe('PaginationPurposeCheckService: Pagination/MissingProperty (F13)', () => {
  it('a cursor scheme with no next_cursor_param property raises Pagination/MissingProperty (Error) at pagination[0].request naming next_cursor_param', async () => {
    const findings = await findPurposeFindings([
      '  - name: cursor_page',
      '    type: cursor',
      '    request:',
      '      limit: { type: integer, x-stainless-pagination-property: { purpose: max_per_page } }',
      '    response:',
      '      data: { type: array, x-stainless-pagination-property: { purpose: items } }',
      '      next_cursor: { type: string, x-stainless-pagination-property: { purpose: next_cursor_field } }',
    ]);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.slice(0, 3)).toEqual([
      'Pagination/MissingProperty',
      'error',
      'pagination[0].request',
    ]);
    expect(findings[0]?.[3]).toContain('next_cursor_param');
  });

  it('a scheme with no items raises Pagination/MissingProperty at pagination[0].response', async () => {
    const findings = await findPurposeFindings([
      '  - name: cursor_page',
      '    type: cursor',
      '    request:',
      '      after: { type: string, x-stainless-pagination-property: { purpose: next_cursor_param } }',
      '    response:',
      '      next_cursor: { type: string, x-stainless-pagination-property: { purpose: next_cursor_field } }',
    ]);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.slice(0, 3)).toEqual([
      'Pagination/MissingProperty',
      'error',
      'pagination[0].response',
    ]);
    expect(findings[0]?.[3]).toContain('items');
  });

  it('a scheme with neither fragment is located at the scheme, one finding per missing purpose, naming each', async () => {
    const findings = await findPurposeFindings(['  - name: cursor_page', '    type: cursor']);

    expect(findings.map(([code, , keyPath]) => [code, keyPath])).toEqual([
      ['Pagination/MissingProperty', 'pagination[0]'],
      ['Pagination/MissingProperty', 'pagination[0]'],
      ['Pagination/MissingProperty', 'pagination[0]'],
    ]);
    expect(
      findings.map(([, , , message]) =>
        ['items', 'next_cursor_param', 'next_cursor_field'].map((purpose) =>
          message.includes(purpose),
        ),
      ),
    ).toEqual([
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ]);
  });

  it('a request purpose missing from a scheme with no request is located at the scheme, not at a request key it does not have', async () => {
    const findings = await findPurposeFindings([
      '  - name: cursor_page',
      '    type: cursor',
      '    response:',
      '      data: { type: array, x-stainless-pagination-property: { purpose: items } }',
      '      next_cursor: { type: string, x-stainless-pagination-property: { purpose: next_cursor_field } }',
    ]);

    expect(findings.map(([code, , keyPath]) => [code, keyPath])).toEqual([
      ['Pagination/MissingProperty', 'pagination[0]'],
    ]);
    expect(findings[0]?.[3]).toContain('next_cursor_param');
  });
});
