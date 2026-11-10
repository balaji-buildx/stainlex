import type { ISdkModel } from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';

describe('PythonLanguageProfile', () => {
  const profile = createTestPythonModule().pythonWriter.languageProfile;
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
  });

  it('names members, arguments and options as written, and types in PascalCase', () => {
    expect(profile.target).toBe('python');
    expect(profile.sourceCommentMarker).toBe('#');
    expect(profile.toMemberName('cards', model.casing)).toBe('cards');
    expect(profile.toArgumentName('card_id', model.casing)).toBe('card_id');
    expect(profile.toClientOptionName('api_key', model.casing)).toBe('api_key');
    expect(profile.toTypeName('card_detail', model.casing)).toBe('CardDetail');
  });

  it('writes Python literals', () => {
    expect(profile.toScalarLiteral('a "b"')).toBe('"a \\"b\\""');
    expect(profile.toScalarLiteral(true)).toBe('True');
    expect(profile.toScalarLiteral(false)).toBe('False');
    expect(profile.toScalarLiteral(2.5)).toBe('2.5');
    expect(profile.toPropertyKey('name')).toBe('"name"');
  });

  it('lists what the writer writes, and nothing it never writes', () => {
    expect(
      profile.listWrittenResources(model).map(({ className, filePath }) => [className, filePath]),
    ).toEqual([['CardsResource', 'src/acme/resources/cards.py']]);
    expect(profile.listWrittenModels(['cards'], model).map(({ name }) => name)).toEqual(['Card']);
    expect(profile.listModelOnlyResourcePaths(model)).toEqual([]);
    expect(profile.hasWrittenWebSocketMethod(model)).toBe(false);
    expect(profile.hasWrittenVerifiedWebhookMethod(model)).toBe(false);
  });

  it('comments a configured file header with #', () => {
    expect(profile.buildFileHeaderBlock('Copyright Acme\n\nAll rights', '#')).toBe(
      '# Copyright Acme\n#\n# All rights\n',
    );
    expect(profile.buildFileHeaderBlock(null, '#')).toBe('');
  });

  it('renders the ON-7 example members as Python', () => {
    expect(profile.codeFenceLanguage).toBe('python');
    expect(
      profile.renderClientConstruction?.('client', 'Acme', [
        { name: 'api_key', valueSource: profile.renderEnvironmentRead?.('ACME_API_KEY') ?? '' },
      ]),
    ).toBe('client = Acme(\n    api_key=os.environ.get("ACME_API_KEY"),\n)');
    expect(profile.renderClientConstruction?.('client', 'Acme', [])).toBe('client = Acme()');
    expect(
      profile.renderParamsObject?.([
        { name: 'name', valueSource: '"x"' },
        { name: 'count', valueSource: '2' },
      ]),
    ).toBe('name="x", count=2');
    expect(profile.renderIteration?.('card', 'client.cards.list()')).toBe(
      'for card in client.cards.list():',
    );
  });
});
