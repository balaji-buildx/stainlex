import type { ISdkModel } from '@stainlex/sdk-model';
import { ArtefactKind, ReadmeSectionKind, UnwritableSdkModelException } from '@stainlex/writer-kit';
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
    expect(profile.toMemberName('cards', model.casing)).toBe('cards');
    expect(profile.toArgumentName('card_id', model.casing)).toBe('card_id');
    expect(profile.toClientOptionName('api_key', model.casing)).toBe('api_key');
    expect(profile.toTypeName('card_detail', model.casing)).toBe('CardDetail');
  });

  it('escapes a keyword member through the naming service', () => {
    expect(profile.toMemberName('class', model.casing)).toBe('class_');
    expect(profile.toArgumentName('from', model.casing)).toBe('from_');
    expect(profile.toClientOptionName('api_key', model.casing)).toBe('api_key');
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
  });

  it('renders the ON-7 example members as Python', () => {
    expect(profile.codeFenceLanguage).toBe('python');
    expect(
      profile.renderClientConstruction('client', 'Acme', [
        {
          name: 'api_key',
          valueSource: profile.renderEnvironmentRead('ACME_API_KEY'),
          comment: null,
        },
        { name: 'max_retries', valueSource: '0', comment: 'default is 2' },
      ]),
    ).toBe(
      'client = Acme(\n    api_key=os.environ.get("ACME_API_KEY"),\n    max_retries=0,  # default is 2\n)',
    );
    expect(profile.renderClientConstruction('client', 'Acme', [])).toBe('client = Acme()');
    expect(
      profile.renderParamsObject([
        { name: 'name', valueSource: '"x"', comment: null },
        { name: 'count', valueSource: '2', comment: null },
      ]),
    ).toBe('name="x", count=2');
    expect(profile.renderIteration('card', 'client.cards.list()')).toBe(
      'for card in client.cards.list():',
    );
    expect(profile.renderAsyncIteration('card', 'client.cards.list()')).toBe(
      'async for card in client.cards.list():',
    );
  });

  it("plans O's README sections and writes the README and api.md", () => {
    expect(profile.artefactSupport.writtenArtefacts).toEqual(
      expect.arrayContaining([ArtefactKind.readme, ArtefactKind.apiMd]),
    );
    expect(profile.readmeSectionPlan.slice(0, 5)).toEqual([
      ReadmeSectionKind.introduction,
      ReadmeSectionKind.attribution,
      ReadmeSectionKind.documentation,
      ReadmeSectionKind.installation,
      ReadmeSectionKind.usage,
    ]);
    expect(profile.hasApiMdTitle).toBe(false);
  });

  it('writes Python literals for a nested value', () => {
    expect(profile.nullLiteral).toBe('None');
    expect(profile.renderArrayLiteral(['1', '"a"'])).toBe('[1, "a"]');
    expect(
      profile.renderObjectLiteral([{ name: 'label', valueSource: 'None', comment: null }]),
    ).toBe('{"label": None}');
    expect(profile.renderObjectLiteral([])).toBe('{}');
  });

  it('writes the api.md Types fence, wrapped past 100 characters, and a method line', () => {
    expect(profile.renderApiMdTypes('src/acme/resources/cards.py', ['Card'])).toEqual([
      '```python',
      'from acme.types import Card',
      '```',
    ]);
    expect(profile.renderApiMdTypes('src/acme/resources/cards.py', [])).toEqual([]);
    const longNames = [
      'AReallyLongTypeNameOne',
      'AReallyLongTypeNameTwo',
      'AReallyLongTypeNameThree',
      'AReallyLongTypeNameFour',
    ];
    expect(profile.renderApiMdTypes('src/acme/resources/cards.py', longNames)).toEqual([
      '```python',
      'from acme.types import (',
      ...longNames.map((name) => `    ${name},`),
      ')',
      '```',
    ]);
    expect(() => profile.renderApiMdTypes('types/cards.py', ['Card'])).toThrow(
      UnwritableSdkModelException,
    );
    const [method] = model.resources.flatMap(({ methods }) => methods);
    if (method === undefined) {
      throw new Error('the skeleton fixture lost its methods');
    }
    expect(
      profile.renderApiMdMethodLine(
        method,
        { clientPath: 'client.cards', filePath: 'src/acme/resources/cards.py' },
        model,
      ),
    ).toBe(
      '- <code title="get /cards/{card_id}">client.cards.<a href="./src/acme/resources/cards.py">retrieve</a>(card_id) -> <a href="./src/acme/types/card.py">Card</a></code>',
    );
  });
});
