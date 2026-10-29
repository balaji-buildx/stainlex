import { describe, expect, it } from 'vitest';

import { TypeScriptNamingService } from './typescript-naming.service.js';

describe('TypeScriptNamingService', () => {
  const naming = new TypeScriptNamingService();

  it.each([
    ['account_id', 'accountID'],
    ['api_key', 'apiKey'],
    ['base_url', 'baseURL'],
    ['retrieve', 'retrieve'],
    ['list_all', 'listAll'],
  ])('camelCases %s as %s, upper-casing initialisms after the first word', (name, expected) => {
    expect(naming.toCamelCase(name)).toBe(expected);
  });

  it('PascalCases a class name and kebab-cases its file', () => {
    expect(naming.toPascalCase('account_holders')).toBe('AccountHolders');
    expect(naming.toPascalCase('api_keys')).toBe('APIKeys');
    expect(naming.toFileName('account_holders')).toBe('account-holders');
  });

  it('quotes a property key only when it is not an identifier', () => {
    expect(naming.toPropertyKey('account_id')).toBe('account_id');
    expect(naming.toPropertyKey('x-request-id')).toBe("'x-request-id'");
  });

  it('spells a name as title words for prose', () => {
    expect(naming.toTitleWords('api_key')).toBe('API Key');
  });
});
