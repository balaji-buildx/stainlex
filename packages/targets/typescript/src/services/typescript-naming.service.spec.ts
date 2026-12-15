import { defaultInitialisms, ModelNamingService, type ICasingModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { TypeScriptNamingService } from './typescript-naming.service.js';

/** The casing of a config with no `custom_casings`. */
const casing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };

describe('TypeScriptNamingService', () => {
  const naming = new TypeScriptNamingService(new ModelNamingService());

  it.each([
    ['account_id', 'accountID'],
    ['api_key', 'apiKey'],
    ['base_url', 'baseURL'],
    ['retrieve', 'retrieve'],
    ['list_all', 'listAll'],
  ])('camelCases %s as %s, upper-casing initialisms after the first word', (name, expected) => {
    expect(naming.toCamelCase(name, casing)).toBe(expected);
  });

  it.each([
    ['snapshotId', 'snapshotID'],
    ['volumeId', 'volumeID'],
    ['account_id', 'accountID'],
    ['pageSize', 'pageSize'],
    ['id', 'id'],
  ])(
    'hypeman-ts-22f83f9d H5: names the parameter %s %s, a camelCase wire name taking its initialisms',
    (name, expected) => {
      expect(naming.toParameterName(name, casing)).toBe(expected);
    },
  );

  it.each([
    ['ApiKeyAuth', 'apiKeyAuth'],
    ['bearer', 'bearerAuth'],
    ['api_key', 'apiKeyAuth'],
  ])('names the credential helper of scheme %s %s', (schemeName, expected) => {
    expect(naming.toAuthHelperName(schemeName, casing)).toBe(expected);
  });

  it.each([
    ['ApiKeyAuth', 'apiKeyAuth'],
    ['bearer', 'bearer'],
    ['api_key', 'apiKey'],
    ['x-token', 'xToken'],
  ])('keys scheme %s in __security as %s, with no Auth suffix (X2)', (schemeName, expected) => {
    expect(naming.toSecurityRequirementKey(schemeName, casing)).toBe(expected);
  });

  it('PascalCases a class name and kebab-cases its file', () => {
    expect(naming.toPascalCase('account_holders', casing)).toBe('AccountHolders');
    expect(naming.toPascalCase('api_keys', casing)).toBe('APIKeys');
    expect(naming.toFileName('account_holders')).toBe('account-holders');
  });

  it('quotes a property key only when it is not an identifier', () => {
    expect(naming.toPropertyKey('account_id')).toBe('account_id');
    expect(naming.toPropertyKey('x-request-id')).toBe("'x-request-id'");
  });

  it('escapes a quoted property key so a wire name cannot end the literal (CodeQL js/incomplete-sanitization)', () => {
    expect(naming.toPropertyKey("it's")).toBe("'it\\'s'");
    expect(naming.toPropertyKey("a\\'; evil(); '")).toBe("'a\\\\\\'; evil(); \\''");
    expect(naming.toPropertyKey('line\nbreak')).toBe("'line\\nbreak'");
  });

  it('spells a name as title words for prose', () => {
    expect(naming.toTitleWords('api_key', casing)).toBe('API Key');
  });

  it('applies custom_casings from the SDK model', () => {
    const acmeCasing: ICasingModel = {
      ...casing,
      overrides: [
        {
          word: 'acme',
          snake: null,
          pascal: 'ACME',
          capital: null,
          camel: null,
          singular: null,
          plural: null,
        },
      ],
    };

    expect(naming.toPascalCase('acme_clients', acmeCasing)).toBe('ACMEClients');
    expect(naming.toCamelCase('new_acme', acmeCasing)).toBe('newACME');
  });

  it.each([
    ['ModelInfo', 'page', 'ModelInfosPage'],
    ['MessageBatch', 'page', 'MessageBatchesPage'],
    ['FileMetadata', 'page', 'FileMetadataPage'],
    ['Policy', 'page', 'PoliciesPage'],
    ['SkillListResponse', 'page_cursor', 'SkillListResponsesPageCursor'],
    ['DisputeV2', 'cursor_page', 'DisputeV2sCursorPage'],
    ['BGPPrefix', 'single_page', 'BGPPrefixesSinglePage'],
  ])(
    'toPageAliasName(%s, %s) is %s, the page class after the plural item (AN, LI, CF)',
    (itemName, schemeName, expected) => {
      expect(naming.toPageAliasName(itemName, schemeName, casing)).toBe(expected);
    },
  );

  it('departs from OpenAI, whose alias ends in Page whatever the class (UNCONFIRMED cause; cf810ed5 batches.ts:56)', () => {
    const openAiAlias = 'BatchesPage';

    expect(naming.toPageAliasName('Batch', 'cursor_page', casing)).toBe('BatchesCursorPage');
    expect(naming.toPageAliasName('Batch', 'cursor_page', casing)).not.toBe(openAiAlias);
  });

  it('a casing override {singular: person, plural: people} gives PeoplePage', () => {
    const peopleCasing: ICasingModel = {
      ...casing,
      overrides: [
        {
          word: 'person',
          snake: null,
          pascal: null,
          capital: null,
          camel: null,
          singular: 'person',
          plural: 'people',
        },
      ],
    };

    expect(naming.toPageAliasName('Person', 'page', peopleCasing)).toBe('PeoplePage');
  });
});
