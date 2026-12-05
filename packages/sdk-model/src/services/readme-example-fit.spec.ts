import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { readmeMethodSlotRules } from '../constants/readme-method-slot-rules.constant.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** A cards API: a cursor-id list and a retrieve. */
const cardsSpec = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /cards:',
  '    get:',
  '      parameters:',
  '        - { name: starting_after, in: query, schema: { type: string } }',
  '      responses:',
  '        "200":',
  '          description: A page of cards.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                required: [data, has_more]',
  '                properties:',
  "                  data: { type: array, items: { $ref: '#/components/schemas/Card' } }",
  '                  has_more: { type: boolean }',
  '  /cards/{card_id}:',
  '    get:',
  '      parameters:',
  '        - { name: card_id, in: path, required: true, schema: { type: string } }',
  '      responses:',
  '        "200":',
  '          description: A card.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Card' }",
  '    put:',
  '      parameters:',
  '        - { name: card_id, in: path, required: true, schema: { type: string } }',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [card]',
  "              properties: { card: { $ref: '#/components/schemas/Card' } }",
  '      responses:',
  '        "200":',
  '          description: A card.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Card' }",
  '  /wallets:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [wallet]',
  "              properties: { wallet: { $ref: '#/components/schemas/Wallet' } }",
  '      responses:',
  '        "200":',
  '          description: A wallet.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Wallet' }",
  'components:',
  '  schemas:',
  '    Card:',
  '      type: object',
  '      required: [id, label]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  '        label: { type: string }',
  '    Wallet:',
  '      type: object',
  '      required: [id, card]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  "        card: { $ref: '#/components/schemas/Card' }",
  '',
].join('\n');

/** A cursor-id scheme that fits `GET /cards`. */
const cursorIdScheme = [
  'pagination:',
  '  - name: cursor_id_page',
  '    type: cursor_id',
  '    request:',
  '      starting_after: { type: string, x-stainless-pagination-property: { purpose: next_cursor_id_param } }',
  '    response:',
  '      data:',
  '        type: array',
  '        x-stainless-pagination-property: { purpose: items }',
  '        items:',
  '          type: object',
  '          properties:',
  '            id: { type: string, x-stainless-pagination-property: { purpose: cursor_item_id } }',
  '      has_more: { type: boolean, x-stainless-pagination-property: { purpose: has_next_page } }',
];

/**
 * Writes the cards config with the given README slots.
 *
 * @param slots - the `readme.example_requests` slots, one flow map per line.
 * @param pagination - the `pagination` block's lines, or none.
 */
function cardsConfig(slots: readonly string[], pagination: readonly string[] = []): string {
  return [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    ...pagination,
    'resources:',
    '  cards:',
    '    models: { card: Card, wallet: Wallet }',
    '    methods:',
    '      list_cards: get /cards',
    '      retrieve: get /cards/{card_id}',
    '      replace: put /cards/{card_id}',
    '      create_wallet: post /wallets',
    'readme:',
    '  example_requests:',
    ...slots.map((slot) => `    ${slot}`),
    'targets:',
    '  typescript: { package_name: acme }',
    '',
  ].join('\n');
}

describe('README example fit: the pagination slot (F34, P1)', () => {
  it('onebusaway-python-1.31.0: a pagination slot on an SDK with no paginated method is a Config/KeyNotApplicable Warning at the slot, as O builds it with no pagination section (parity round 1, M7; O stainless.yml:247-250 with every method `paginated: false`, O README.md@b90fe1f)', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      cardsSpec,
      cardsConfig([
        `default: { endpoint: 'get /cards/{card_id}', params: { card_id: c1 } }`,
        'pagination: { assign_to: card }',
      ]),
    );

    expect(diagnostics.find(({ code }) => code === 'Config/KeyNotApplicable')).toMatchObject({
      severity: DiagnosticSeverity.warning,
      location: { spec: null, config: { keyPath: 'readme.example_requests.pagination' } },
    });
  });

  it('a pagination slot naming a method that is not paginated is ReadmeExample/MethodNotPaginated', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      cardsSpec,
      cardsConfig(
        [
          `default: { endpoint: 'get /cards/{card_id}', params: { card_id: c1 } }`,
          `pagination: { endpoint: 'get /cards/{card_id}', params: { card_id: c1 } }`,
        ],
        cursorIdScheme,
      ),
    );

    expect(
      diagnostics.find(({ code }) => code === 'ReadmeExample/MethodNotPaginated'),
    ).toMatchObject({
      severity: DiagnosticSeverity.warning,
    });
    expect(diagnostics.some(({ code }) => code === 'Config/KeyNotApplicable')).toBe(false);
  });

  it('a pagination slot naming the paginated method raises neither finding', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      cardsSpec,
      cardsConfig(
        [
          `default: { endpoint: 'get /cards/{card_id}', params: { card_id: c1 } }`,
          'pagination: { endpoint: get /cards }',
        ],
        cursorIdScheme,
      ),
    );

    expect(
      diagnostics.filter(({ code }) =>
        ['Config/KeyNotApplicable', 'ReadmeExample/MethodNotPaginated'].includes(code),
      ),
    ).toEqual([]);
  });
});

describe('README example fit: read-only fields (F34, TS-2)', () => {
  it('drops a read-only field of a model used on both sides from the request example, as UnknownProperty', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      cardsSpec,
      cardsConfig([
        `default: { endpoint: 'put /cards/{card_id}', params: { card_id: c1, card: { id: c1, label: Gold } } }`,
      ]),
    );

    expect(model.readmeExamples[0]?.params).toEqual({ card_id: 'c1', card: { label: 'Gold' } });
    expect(diagnostics.find(({ code }) => code === 'ReadmeExample/UnknownProperty')).toMatchObject({
      severity: DiagnosticSeverity.note,
    });
  });

  it('drops read-only fields at every depth of a nested model used on both sides', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      cardsSpec,
      cardsConfig([
        'default: { endpoint: post /wallets, params: { wallet: { id: w1, card: { id: c1, label: Gold } } } }',
      ]),
    );

    expect(model.readmeExamples[0]?.params).toEqual({ wallet: { card: { label: 'Gold' } } });
    expect(
      diagnostics
        .filter(({ code }) => code === 'ReadmeExample/UnknownProperty')
        .map(({ message }) => message.split(',')[0]),
    ).toEqual(['The README example passes wallet.id', 'The README example passes wallet.card.id']);
  });
});

describe('README example fit: the slot severities (F34, M7 parity round 1)', () => {
  it('onebusaway-python-1.31.0: only the pagination slot drops Config/KeyNotApplicable to a Warning; the streaming slot, which no pin shows, stays an Error', () => {
    expect(
      readmeMethodSlotRules.map(({ slot, keyNotApplicableSeverity }) => [
        slot,
        keyNotApplicableSeverity,
      ]),
    ).toEqual([
      ['pagination', DiagnosticSeverity.warning],
      ['streaming', DiagnosticSeverity.error],
    ]);
  });
});
