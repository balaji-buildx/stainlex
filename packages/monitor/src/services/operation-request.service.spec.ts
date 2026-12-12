import { beforeAll, describe, expect, it } from 'vitest';

import { CallStepInvalidException } from '../exceptions/call-step-invalid.exception.js';
import { OperationUnknownException } from '../exceptions/operation-unknown.exception.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import { OperationLookupService } from './operation-lookup.service.js';
import { buildCardsApiModel, cardsStepContext } from './operation-model.spec-support.js';
import { OperationRequestService } from './operation-request.service.js';

const service = new OperationRequestService();
const tokenValue = 'tok-test-value';
let apiModel: IMonitorApiModel;

beforeAll(async () => {
  apiModel = await buildCardsApiModel();
});

describe('OperationRequestService', () => {
  it('builds GET /cards/{card_id} from cards.retrieve', () => {
    const built = service.build(
      'cards.retrieve',
      { card_id: '{{cardId}}' },
      apiModel,
      cardsStepContext(apiModel, { CARDS_TOKEN: tokenValue }),
    );
    expect(built.request?.method).toBe('GET');
    expect(built.request?.url).toBe('https://api.cards.invalid/cards/card%201%2F2');
    expect(built.request?.body).toBeNull();
  });

  it('puts a query parameter in the query', () => {
    const built = service.build(
      'cards.list',
      { limit: 5, status: 'active' },
      apiModel,
      cardsStepContext(apiModel, { CARDS_TOKEN: tokenValue }),
    );
    expect(built.request?.url).toBe('https://api.cards.invalid/cards?limit=5&status=active');
  });

  it('applies a bearer token from the SDK env var', () => {
    const built = service.build(
      'cards.retrieve',
      { card_id: 'c1' },
      apiModel,
      cardsStepContext(apiModel, { CARDS_TOKEN: tokenValue }),
    );
    expect(built.request?.headers.authorization).toBe(`Bearer ${tokenValue}`);
  });

  it('names the env var no source holds and sends nothing', () => {
    const built = service.build(
      'cards.retrieve',
      { card_id: 'c1' },
      apiModel,
      cardsStepContext(apiModel, {}),
    );
    expect(built.request).toBeNull();
    expect(built.unresolvedNames).toEqual(['env.CARDS_TOKEN']);
  });

  it('raises OperationUnknown naming cards.retrieve for card.retrieve', () => {
    const lookup = new OperationLookupService();
    expect(() => lookup.requireMethod(apiModel.model, 'card.retrieve')).toThrow(
      OperationUnknownException,
    );
    expect(() => lookup.requireMethod(apiModel.model, 'card.retrieve')).toThrow('cards.retrieve');
  });

  it('reads nested accounts.cards.list with basic credentials', () => {
    const built = service.build(
      'accounts.cards.list',
      { account_id: 'a1' },
      apiModel,
      cardsStepContext(apiModel, { CARDS_USER: 'user', CARDS_PASS: 'pass' }),
    );
    expect(built.request?.url).toBe('https://api.cards.invalid/accounts/a1/cards');
    expect(built.request?.headers.authorization).toBe(
      `Basic ${Buffer.from('user:pass').toString('base64')}`,
    );
  });

  it('encodes basic credentials without Buffer', () => {
    const built = service.build(
      'accounts.cards.list',
      { account_id: 'a1' },
      apiModel,
      cardsStepContext(apiModel, { CARDS_USER: 'usér', CARDS_PASS: 'päss:wörd' }),
    );
    expect(built.request?.headers.authorization).toBe(
      `Basic ${Buffer.from('usér:päss:wörd').toString('base64')}`,
    );
  });

  it('sends a JSON body and an API key header from cards.create', () => {
    const built = service.build(
      'cards.create',
      { holder: 'Ada', limit: 10 },
      apiModel,
      cardsStepContext(apiModel, { CARDS_API_KEY: 'key-test-value' }),
    );
    expect(built.request?.method).toBe('POST');
    expect(built.request?.headers['x-api-key']).toBe('key-test-value');
    expect(built.request?.headers['content-type']).toBe('application/json');
    expect(new TextDecoder().decode(built.request?.body ?? new Uint8Array())).toBe(
      '{"holder":"Ada","limit":10}',
    );
  });

  it('rejects an argument the operation does not take', () => {
    expect(() =>
      service.build('cards.retrieve', { id: 'c1' }, apiModel, cardsStepContext(apiModel, {})),
    ).toThrow(CallStepInvalidException);
  });
});
