import type { IJsonObject, JsonValue } from '@stainlex/config';
import { beforeAll, describe, expect, it } from 'vitest';

import { SpecPointerService } from '@stainlex/openapi';

import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IResolvedResponseSchema } from '../interfaces/i-resolved-response-schema.js';
import type { IResponseValidatorLookup } from '../interfaces/i-response-validator-lookup.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import { OperationMatchService } from './operation-match.service.js';
import { buildCardsApiModel } from './operation-model.spec-support.js';
import { ResponseSchemaService } from './response-schema.service.js';

const getCard = { specPointer: '/paths/~1cards~1{card_id}/get' };
const service = new ResponseSchemaService(new SpecPointerService());
const source = new AjvCompilingValidatorSource();
let apiModel: IMonitorApiModel;

beforeAll(async () => {
  apiModel = await buildCardsApiModel();
});

/** Validates a body against a schema compiled for a fresh run's lookup cache. */
function validateAgainst(schema: IResolvedResponseSchema, body: JsonValue): readonly string[] {
  const { validator, reason } = service.lookUp(schema, source, new Map());
  if (validator === null) {
    throw new Error(`no validator: ${String(reason)}`);
  }
  return service.validate(validator, body);
}

/** Resolves the `getCard` 200 schema and validates a body against it. */
function validateCard(body: JsonValue): readonly string[] {
  const schema = service.resolve(apiModel, getCard, 200);
  if (schema === null) {
    throw new Error('getCard 200 has no schema');
  }
  return validateAgainst(schema, body);
}

describe('ResponseSchemaService (F48, task 935)', () => {
  it('fails when a field drifts from string to number', () => {
    expect(validateCard({ id: 42 })).toEqual(['at /id: expected string, got 42']);
  });

  it('passes a nullable field holding null', () => {
    expect(validateCard({ id: 'c1', nickname: null })).toEqual([]);
  });

  it('names at most the first three errors', () => {
    const schema: IResolvedResponseSchema = {
      pointer: '/p',
      schema: { type: 'object', required: ['a', 'b', 'c', 'd'] },
      openapiVersion: '3.0',
    };
    expect(validateAgainst(schema, {})).toHaveLength(3);
  });

  it('picks 2XX when no exact status is declared', () => {
    const freeze = { specPointer: '/paths/~1cards~1{card_id}~1freeze/post' };
    expect(service.resolve(apiModel, freeze, 201)?.pointer).toBe(
      '/paths/~1cards~1{card_id}~1freeze/post/responses/2XX/content/application~1json/schema',
    );
  });

  it('resolves every response schema of every operation, as resolve does for its status', () => {
    const schemas = service.resolveEvery(apiModel);
    const pointers = schemas.map(({ pointer }) => pointer);

    expect(new Set(pointers).size).toBe(pointers.length);
    expect(pointers).toContain(
      '/paths/~1cards~1{card_id}~1freeze/post/responses/2XX/content/application~1json/schema',
    );
    const getCard200 = service.resolve(apiModel, getCard, 200);
    expect(schemas.find(({ pointer }) => pointer === getCard200?.pointer)).toEqual(getCard200);
  });

  it('skips, never passes, when the status has no schema', () => {
    const remove = { specPointer: '/paths/~1cards~1{card_id}/delete' };
    expect(service.resolve(apiModel, remove, 204)).toBeNull();
    expect(service.resolve(apiModel, getCard, 404)).toBeNull();
  });

  it('compiles each pointer once per run cache', () => {
    const schema = service.resolve(apiModel, getCard, 200);
    const cache = new Map<string, IResponseValidatorLookup>();
    if (schema !== null) {
      const first = service.lookUp(schema, source, cache);
      expect(service.lookUp(schema, source, cache)).toBe(first);
    }
    expect(cache.size).toBe(1);
  });
});

/** Validates a body against a hand-written schema compiled for the given OpenAPI version. */
function validateWith(
  version: '3.0' | '3.1',
  schema: IJsonObject,
  body: JsonValue,
): readonly string[] {
  return validateAgainst({ pointer: '/p', schema, openapiVersion: version }, body);
}

describe('ResponseSchemaService keyword translation (F48, task 935)', () => {
  const dog = { type: 'object', required: ['kind'], properties: { kind: { type: 'string' } } };

  it('validates a discriminator with mapping through its oneOf', () => {
    const schema = {
      oneOf: [dog, { type: 'object', required: ['bark'] }],
      discriminator: { propertyName: 'kind', mapping: { dog: '#/oneOf/0' } },
    };
    expect(validateWith('3.0', schema, { kind: 'dog' })).toEqual([]);
    expect(validateWith('3.0', schema, { kind: 5 }).length).toBeGreaterThan(0);
  });

  it('validates a discriminator whose tag has no const or enum', () => {
    const schema = { oneOf: [dog], discriminator: { propertyName: 'kind' } };
    expect(validateWith('3.0', schema, { kind: 'x' })).toEqual([]);
  });

  it('reads boolean exclusiveMinimum in a 3.0 schema', () => {
    const schema = { type: 'integer', minimum: 5, exclusiveMinimum: true };
    expect(validateWith('3.0', schema, 5)).toHaveLength(1);
    expect(validateWith('3.0', schema, 6)).toEqual([]);
  });

  it('keeps properties named like keywords and leaves enum data alone', () => {
    const schema = {
      type: 'object',
      properties: { discriminator: { type: 'string' }, exclusiveMinimum: { type: 'boolean' } },
    };
    expect(validateWith('3.0', schema, { discriminator: 'a', exclusiveMinimum: true })).toEqual([]);
    expect(validateWith('3.0', schema, { discriminator: 1 })[0]).toContain('/discriminator');
    const enumSchema = { enum: [{ discriminator: { propertyName: 'x' } }] };
    expect(validateWith('3.0', enumSchema, { discriminator: { propertyName: 'x' } })).toEqual([]);
  });

  it('enforces a 2020-12 keyword in a 3.1 schema', () => {
    const schema = { type: 'array', prefixItems: [{ type: 'string' }, { type: 'integer' }] };
    expect(validateWith('3.1', schema, ['a', 1])).toEqual([]);
    expect(validateWith('3.1', schema, ['a', 'b'])).toHaveLength(1);
  });
});

describe('ResponseSchemaService malformed references (F48, task 935)', () => {
  it('reads a response whose $ref has a malformed percent escape as no schema', () => {
    const spec = {
      ...apiModel.spec,
      bundledDocument: {
        paths: {
          '/x': { get: { responses: { '200': { $ref: '#/components/responses/%E0%A4%A' } } } },
        },
      },
    };
    expect(
      service.resolve({ ...apiModel, spec }, { specPointer: '/paths/~1x/get' }, 200),
    ).toBeNull();
  });
});

describe('OperationMatchService (F48, task 935)', () => {
  const matcher = new OperationMatchService(new SpecPointerService());

  it('matches /cards/abc to /cards/{card_id}', () => {
    expect(matcher.match(apiModel.spec, 'GET', '/cards/abc')).toEqual(getCard);
  });

  it('answers null for an unknown path or method', () => {
    expect(matcher.match(apiModel.spec, 'GET', '/nope/abc')).toBeNull();
    expect(matcher.match(apiModel.spec, 'PATCH', '/cards/abc')).toBeNull();
  });
});
