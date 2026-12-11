import type { ValidateFunction } from 'ajv';
import { beforeAll, describe, expect, it } from 'vitest';

import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import { OperationMatchService } from './operation-match.service.js';
import { buildCardsApiModel } from './operation-model.spec-support.js';
import { ResponseSchemaService } from './response-schema.service.js';

const getCard = { specPointer: '/paths/~1cards~1{card_id}/get' };
const service = new ResponseSchemaService();
let apiModel: IMonitorApiModel;

beforeAll(async () => {
  apiModel = await buildCardsApiModel();
});

/** Resolves the `getCard` 200 schema and validates a body against it. */
function validateCard(body: Parameters<ResponseSchemaService['validate']>[1]): readonly string[] {
  const schema = service.resolve(apiModel, getCard, 200);
  if (schema === null) {
    throw new Error('getCard 200 has no schema');
  }
  return service.validate(schema, body, service.createAjv(), new Map());
}

describe('ResponseSchemaService (F48, task 935)', () => {
  it('fails when a field drifts from string to number', () => {
    expect(validateCard({ id: 42 })).toEqual(['at /id: expected string, got 42']);
  });

  it('passes a nullable field holding null', () => {
    expect(validateCard({ id: 'c1', nickname: null })).toEqual([]);
  });

  it('names at most the first three errors', () => {
    const schema = { pointer: '/p', schema: { type: 'object', required: ['a', 'b', 'c', 'd'] } };
    expect(service.validate(schema, {}, service.createAjv(), new Map())).toHaveLength(3);
  });

  it('picks 2XX when no exact status is declared', () => {
    const freeze = { specPointer: '/paths/~1cards~1{card_id}~1freeze/post' };
    expect(service.resolve(apiModel, freeze, 201)?.pointer).toBe(
      '/paths/~1cards~1{card_id}~1freeze/post/responses/2XX/content/application~1json/schema',
    );
  });

  it('skips, never passes, when the status has no schema', () => {
    const remove = { specPointer: '/paths/~1cards~1{card_id}/delete' };
    expect(service.resolve(apiModel, remove, 204)).toBeNull();
    expect(service.resolve(apiModel, getCard, 404)).toBeNull();
  });

  it('compiles each pointer once per run cache', () => {
    const schema = service.resolve(apiModel, getCard, 200);
    const cache = new Map<string, ValidateFunction>();
    const ajv = service.createAjv();
    if (schema !== null) {
      service.validate(schema, { id: 'a' }, ajv, cache);
      service.validate(schema, { id: 'b' }, ajv, cache);
    }
    expect(cache.size).toBe(1);
  });
});

describe('OperationMatchService (F48, task 935)', () => {
  const matcher = new OperationMatchService();

  it('matches /cards/abc to /cards/{card_id}', () => {
    expect(matcher.match(apiModel.spec, 'GET', '/cards/abc')).toEqual(getCard);
  });

  it('answers null for an unknown path or method, so the assertion fails as OperationNotFound', () => {
    expect(matcher.match(apiModel.spec, 'GET', '/nope/abc')).toBeNull();
    expect(matcher.match(apiModel.spec, 'PATCH', '/cards/abc')).toBeNull();
  });
});
