import { describe, expect, it } from 'vitest';

import { ModelNamingService } from './model-naming.service.js';

const modelNamingService = new ModelNamingService();

describe('ModelNamingService', () => {
  it("resolveParamsTypeName('accounts','create') is AccountCreateParams", () => {
    expect(modelNamingService.resolveParamsTypeName('accounts', 'create')).toBe(
      'AccountCreateParams',
    );
  });

  it.each([
    ['account_holders', 'list_all', 'AccountHolderListAllParams'],
    ['entities', 'retrieve', 'EntityRetrieveParams'],
    ['status', 'retrieve', 'StatusRetrieveParams'],
    ['business', 'update', 'BusinessUpdateParams'],
  ])('singularises only the resource: %s + %s is %s', (resourceName, methodName, expected) => {
    expect(modelNamingService.resolveParamsTypeName(resourceName, methodName)).toBe(expected);
  });

  it.each([
    ['acme', 'Acme'],
    ['account', 'Account'],
    ['card_program', 'CardProgram'],
    ['acme-corp', 'AcmeCorp'],
  ])('resolveTypeName(%s) is %s', (configName, expected) => {
    expect(modelNamingService.resolveTypeName(configName)).toBe(expected);
  });
});
