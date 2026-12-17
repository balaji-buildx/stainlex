import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { IMethodModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanMethodEntry } from '../interfaces/i-postman-method-entry.js';
import type { IPostmanRequest } from '../interfaces/i-postman-request.js';
import { PostmanRequestMatchService } from './postman-request-match.service.js';

const cards = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../../test/fixtures/cards.postman_collection.json', import.meta.url)),
    'utf8',
  ),
) as IPostmanCollection;

const service = new PostmanRequestMatchService();

/** A converter request. */
function aRequest(
  method: string,
  path: string[],
  host: string[] = ['{{baseUrl}}'],
): IPostmanRequest {
  return { method, url: { host, path } };
}

/** A method entry keyed as the index keys it. */
function anEntry(methodPath: string, httpMethod: string, path: string): IPostmanMethodEntry {
  const method = { name: methodPath, httpMethod, path } as IMethodModel;
  return { methodPath, method, key: service.toMethodKey(method), folderPath: [] };
}

describe('PostmanRequestMatchService', () => {
  it('keys GET and DELETE on one path apart', () => {
    expect(service.toRequestKey(aRequest('GET', ['cards', ':card_id']))).not.toBe(
      service.toRequestKey(aRequest('DELETE', ['cards', ':card_id'])),
    );
  });

  it('matches :card_id to {card_id}', () => {
    const request = aRequest('GET', ['cards', ':card_id']);

    expect(service.toRequestKey(request)).toBe('GET /cards/{card_id}');
    expect(service.toRequestKey(request)).toBe(
      service.toMethodKey({ httpMethod: 'get', path: '/cards/{card_id}' } as IMethodModel),
    );
  });

  it('matches names holding - and .', () => {
    for (const name of ['card-id', 'card.id']) {
      expect(service.toRequestKey(aRequest('GET', ['cards', `:${name}`]))).toBe(
        `GET /cards/{${name}}`,
      );
    }
  });

  it("ignores an operation's own server when keying", () => {
    expect(service.toRequestKey(aRequest('GET', ['cards'], ['{{cardsBaseUrl}}']))).toBe(
      service.toRequestKey(aRequest('GET', ['cards'])),
    );
  });

  it('pairs the cards collection, an alias under the first method', () => {
    const entries = [
      anEntry('cards.list', 'get', '/cards'),
      anEntry('cards.create', 'post', '/cards'),
      anEntry('cards.retrieve', 'get', '/cards/{card_id}'),
      anEntry('cards.get', 'get', '/cards/{card_id}'),
      anEntry('cards.delete', 'delete', '/cards/{card_id}'),
      anEntry('cards.freeze', 'post', '/cards/{card_id}/freeze'),
      anEntry('accounts.cards.list', 'get', '/accounts/{account_id}/cards'),
    ];

    const result = service.pairRequests(cards, entries);

    expect(result.pairings.map(({ entries: owned }) => owned[0]?.methodPath)).toStrictEqual([
      'cards.list',
      'cards.create',
      'cards.retrieve',
      'cards.delete',
      'cards.freeze',
      'accounts.cards.list',
    ]);
    expect(result.pairings[2]?.entries.map(({ methodPath }) => methodPath)).toStrictEqual([
      'cards.retrieve',
      'cards.get',
    ]);
    expect(result.unmatchedRequests).toStrictEqual([]);
    expect(result.unconvertedMethods).toStrictEqual([]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('warns on a converter request that matches no method', () => {
    const result = service.pairRequests(cards, [anEntry('cards.list', 'get', '/cards')]);

    expect(result.unmatchedRequests).toHaveLength(5);
    expect(result.diagnostics[0]).toMatchObject({
      code: 'Postman/RequestUnmatched',
      severity: 'warning',
    });
  });

  it('warns on a kept method with no converter request', () => {
    const result = service.pairRequests(cards, [anEntry('cards.ghost', 'get', '/ghost')]);

    expect(result.unconvertedMethods.map(({ methodPath }) => methodPath)).toStrictEqual([
      'cards.ghost',
    ]);
    expect(result.diagnostics.at(-1)).toMatchObject({
      code: 'Postman/MethodNotConverted',
      severity: 'warning',
    });
  });
});
