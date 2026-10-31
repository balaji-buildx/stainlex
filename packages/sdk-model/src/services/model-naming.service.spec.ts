import type { IStainlessConfig } from '@stainlex/config';
import { describe, expect, it } from 'vitest';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IArrayTypeReference } from '../interfaces/i-array-type-reference.js';
import type { ICasingModel } from '../interfaces/i-casing-model.js';
import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { IPrimitiveTypeReference } from '../interfaces/i-primitive-type-reference.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import { ModelNamingService } from './model-naming.service.js';
import { defaultCasing } from './type-reference.spec-support.js';

const modelNamingService = new ModelNamingService();

/** A plain string type. */
const text: IPrimitiveTypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: null,
  isNullable: false,
};

/**
 * Builds an unnamed inline object.
 *
 * @param properties - its properties.
 * @returns the object, with no extra properties.
 */
function buildObject(properties: readonly IPropertyModel[]): IObjectTypeReference {
  return {
    kind: TypeReferenceKind.object,
    properties,
    additionalProperties: null,
    composedModels: [],
    unmergedTypes: [],
    isNullable: false,
    nestedName: null,
  };
}

/**
 * Reads a `custom_casings` map into the casing model, with the map's own key order.
 *
 * @param customCasings - the `custom_casings` section.
 * @returns the casing model.
 */
function buildCasing(customCasings: IStainlessConfig['custom_casings']): ICasingModel {
  const keyOrder: IConfigKeyOrder = {
    listChildNames: (parentTokens) =>
      parentTokens.join('.') === 'custom_casings' ? Object.keys(customCasings ?? {}) : [],
  };
  return modelNamingService.buildCasing(
    { organization: { name: 'acme' }, custom_casings: customCasings },
    keyOrder,
  );
}

describe('ModelNamingService', () => {
  it("resolveParamsTypeName('Account','create') is AccountCreateParams", () => {
    expect(modelNamingService.resolveParamsTypeName('Account', 'create', defaultCasing)).toBe(
      'AccountCreateParams',
    );
  });

  it('resolveResponseTypeName names <Resource><Method>Response', () => {
    expect(modelNamingService.resolveResponseTypeName('Account', 'list', defaultCasing)).toBe(
      'AccountListResponse',
    );
  });

  it.each([
    ['account_holders', 'AccountHolder'],
    ['entities', 'Entity'],
    ['status', 'Status'],
    ['business', 'Business'],
    ['api_keys', 'APIKey'],
  ])('singularises the resource in its type prefix: %s is %s', (resourceName, expected) => {
    expect(modelNamingService.resolveTypePrefix([resourceName], false, false, defaultCasing)).toBe(
      expected,
    );
  });

  it('standalone_api drops the type prefix, and use_namespace_in_type_names keeps the ancestors', () => {
    const chain = ['messages', 'batches'];

    expect(modelNamingService.resolveTypePrefix(chain, true, true, defaultCasing)).toBe('');
    expect(modelNamingService.resolveTypePrefix(chain, false, false, defaultCasing)).toBe('Batch');
    expect(modelNamingService.resolveTypePrefix(chain, false, true, defaultCasing)).toBe(
      'MessageBatch',
    );
  });

  it.each([
    ['acme', 'Acme'],
    ['account', 'Account'],
    ['card_program', 'CardProgram'],
    ['acme-corp', 'AcmeCorp'],
    ['api_key', 'APIKey'],
  ])('resolveTypeName(%s) is %s', (configName, expected) => {
    expect(modelNamingService.resolveTypeName(configName, defaultCasing)).toBe(expected);
  });

  it('cases camelCase with the first word lower-case, an initialism included', () => {
    expect(modelNamingService.toCamelCase('account_id', defaultCasing)).toBe('accountID');
    expect(modelNamingService.toCamelCase('api_key', defaultCasing)).toBe('apiKey');
    expect(modelNamingService.toCapitalWords('api_key', defaultCasing)).toBe('API Key');
  });

  it('custom_casings in the casing form overrides one term in every casing', () => {
    const casing = buildCasing({ acme: { pascal: 'ACME', camel: 'acme', capital: 'ACME Corp' } });

    expect(modelNamingService.toPascalCase('acme_client', casing)).toBe('ACMEClient');
    expect(modelNamingService.toCamelCase('acme_client', casing)).toBe('acmeClient');
    expect(modelNamingService.toCamelCase('new_acme', casing)).toBe('newACME');
    expect(modelNamingService.toCapitalWords('acme_client', casing)).toBe('ACME Corp Client');
  });

  it('custom_casings initialism: false removes a default initialism, true adds one', () => {
    const casing = buildCasing({ id: { initialism: false }, pdf: { initialism: true } });

    expect(casing.initialisms).not.toContain('id');
    expect(casing.initialisms.at(-1)).toBe('pdf');
    expect(casing.overrides).toEqual([]);
    expect(modelNamingService.toPascalCase('url_pdf_source_id', casing)).toBe('URLPDFSourceId');
  });

  it('custom_casings singular and plural replace the singular rule for the plural word', () => {
    const casing = buildCasing({
      person: {
        singular: { snake: 'person', pascal: 'Person' },
        plural: { snake: 'people', camel: 'people' },
      },
    });

    expect(casing.overrides).toEqual([
      {
        word: 'person',
        snake: 'person',
        pascal: 'Person',
        capital: null,
        camel: null,
        singular: 'person',
        plural: 'people',
      },
      {
        word: 'people',
        snake: 'people',
        pascal: null,
        capital: null,
        camel: 'people',
        singular: null,
        plural: null,
      },
    ]);
    expect(modelNamingService.resolveTypePrefix(['people'], false, false, casing)).toBe('Person');
  });

  it('a multi-word custom_casings term is matched across words', () => {
    const casing = buildCasing({ fine_tune: { pascal: 'FineTune', camel: 'finetune' } });

    expect(modelNamingService.toPascalCase('fine_tune_job', casing)).toBe('FineTuneJob');
    expect(modelNamingService.toCamelCase('fine_tune_job', casing)).toBe('finetuneJob');
  });

  it('a plain-string custom_casings entry is the term in PascalCase and Capital Words (UNCONFIRMED, ruling T4a)', () => {
    const casing = buildCasing({ acme: 'ACME' });

    expect(modelNamingService.toPascalCase('acme_client', casing)).toBe('ACMEClient');
    expect(modelNamingService.toCamelCase('acme_client', casing)).toBe('acmeClient');
  });
  it('a multi-word term with no camel spelling is camelCased word by word', () => {
    const pascalOnly = buildCasing({ fine_tune: { pascal: 'FineTune' } });
    const plainString = buildCasing({ fine_tune: 'FineTune' });

    expect(modelNamingService.toCamelCase('fine_tune_job', pascalOnly)).toBe('fineTuneJob');
    expect(modelNamingService.toCamelCase('fine_tune_job', plainString)).toBe('fineTuneJob');
    expect(modelNamingService.toCapitalWords('fine_tune_job', pascalOnly)).toBe('Fine Tune Job');
  });

  it('names nested objects <Parent><Property>, an array item after the singular, and leaves a map unnamed', () => {
    const geo = buildObject([{ wireName: 'lat', type: text, isRequired: true, description: null }]);
    const address = buildObject([
      { wireName: 'geo', type: geo, isRequired: false, description: null },
    ]);
    const scopes: IArrayTypeReference = {
      kind: TypeReferenceKind.array,
      items: address,
      minItems: null,
      maxItems: null,
      isNullable: false,
    };

    const named = modelNamingService.nameNestedType(
      address,
      ['Params'],
      'billing_address',
      defaultCasing,
    );
    const items = modelNamingService.nameNestedType(scopes, ['Response'], 'scopes', defaultCasing);
    const map = modelNamingService.nameNestedType(
      { ...buildObject([]), additionalProperties: text },
      ['Params'],
      'labels',
      defaultCasing,
    );

    expect(named).toMatchObject({
      nestedName: { parentNames: ['Params'], name: 'BillingAddress' },
      properties: [
        { type: { nestedName: { parentNames: ['Params', 'BillingAddress'], name: 'Geo' } } },
      ],
    });
    expect(items).toMatchObject({
      items: { nestedName: { parentNames: ['Response'], name: 'Scope' } },
    });
    expect(map).toMatchObject({ nestedName: null });
  });
});
