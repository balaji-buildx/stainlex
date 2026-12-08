import type { IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/**
 * A spec with `x-stainless-naming` at every placement the Anthropic spec uses: a declared model, an
 * undeclared component union, an inline `anyOf` variant that is a `$ref`, one that is a `const` and
 * one that is an array, and an array's `items`.
 */
const anthropicPlacementsSpec = `openapi: 3.0.3
info: { title: Naming, version: 1.0.0 }
paths:
  /blocks:
    post:
      requestBody:
        content:
          application/json:
            schema: { $ref: '#/components/schemas/Block' }
      responses:
        '200':
          description: OK.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/StreamEvent' }
components:
  schemas:
    Block:
      type: object
      properties:
        keep:
          anyOf:
            - $ref: '#/components/schemas/Turns'
            - { type: string, const: all, x-stainless-naming: { csharp: { type_name: All } } }
        content:
          anyOf:
            - $ref: '#/components/schemas/Failure'
              x-stainless-naming: { go: { variant_constructor: NewFailure } }
            - type: array
              items: { type: string }
              x-stainless-naming: { python: { type_name: Content }, ruby: { type_name: Content } }
        usage:
          type: array
          items:
            oneOf: [{ type: string }, { type: integer }]
            x-stainless-naming: { java: { type_name: UsageItems } }
    Turns: { type: object, properties: { value: { type: integer } } }
    Failure: { type: object, properties: { code: { type: string } } }
    StartEvent:
      type: object
      x-stainless-naming: { go: { model_name: StartEvent } }
      properties: { type: { type: string } }
    StopEvent: { type: object, properties: { reason: { type: string } } }
    StreamEvent:
      oneOf:
        - $ref: '#/components/schemas/StartEvent'
        - $ref: '#/components/schemas/StopEvent'
      x-stainless-naming: { go: { model_name: StreamEvent } }
`;

/** The config: `blocks.create`, with `StartEvent` declared and every other schema inline. */
const blocksConfig = `organization: { name: acme }
environments: { production: https://x.example }
readme: {}
resources:
  blocks:
    models: { start_event: StartEvent }
    methods:
      create: post /blocks
`;

/**
 * Finds the one method of the `blocks` resource.
 *
 * @param model - the SDK model.
 * @returns `blocks.create`.
 */
function findCreate(model: ISdkModel): IMethodModel {
  const method = model.resources[0]?.methods[0];
  if (method === undefined) {
    throw new Error('blocks.create was not built');
  }
  return method;
}

/**
 * Finds a body parameter's type.
 *
 * @param model - the SDK model.
 * @param wireName - the parameter.
 * @returns its type.
 */
function typeOf(model: ISdkModel, wireName: string): TypeReference | undefined {
  return findCreate(model).parameters.find((parameter) => parameter.wireName === wireName)?.type;
}

/**
 * Lists the findings about `x-stainless-naming`.
 *
 * @param diagnostics - every finding.
 * @returns each one's code, severity and pointer.
 */
function namingFindings(diagnostics: readonly IDiagnostic[]): Array<[string, string, string]> {
  return diagnostics
    .filter(({ location }) => location.spec?.jsonPointer.includes('x-stainless-naming') === true)
    .map(({ code, severity, location }) => [code, severity, location.spec?.jsonPointer ?? '']);
}

describe('SchemaExtensionService: x-stainless-typescript-use-array-suffix (F21; erratum 33-R2)', () => {
  it('marks the inline array item that carries it, with no Config/NotYetHonoured', async () => {
    const spec = anthropicPlacementsSpec.replace(
      '            oneOf: [{ type: string }, { type: integer }]\n',
      [
        '            type: object',
        '            x-stainless-typescript-use-array-suffix: true',
        '            properties: { tokens: { type: integer } }',
        '',
      ].join('\n'),
    );
    const { model, diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
    expect(typeOf(model, 'usage')).toMatchObject({
      kind: TypeReferenceKind.array,
      items: { kind: TypeReferenceKind.object, hasArraySuffix: true },
    });
  });

  it('is Config/NotYetHonoured on a declared model, whose name the config gives', async () => {
    const spec = anthropicPlacementsSpec.replace(
      '      x-stainless-naming: { go: { model_name: StartEvent } }\n',
      '      x-stainless-typescript-use-array-suffix: true\n',
    );
    const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(
      diagnostics
        .filter(({ code }) => code === 'Config/NotYetHonoured')
        .map(({ severity, location }) => [severity, location.spec?.jsonPointer]),
    ).toEqual([
      ['error', '/components/schemas/StartEvent/x-stainless-typescript-use-array-suffix'],
    ]);
  });
});

describe('SchemaExtensionService: x-stainless-naming on schemas (F7, F8; erratum 33-R1)', () => {
  it("the Anthropic spec's naming entries raise no Config/NotYetHonoured, each carried by its type, its union variant or its model", async () => {
    const { model, diagnostics } = await buildInlineSdkModel(anthropicPlacementsSpec, blocksConfig);

    expect(namingFindings(diagnostics)).toEqual([]);
    expect(typeOf(model, 'keep')).toMatchObject({
      kind: TypeReferenceKind.union,
      namingOverrides: [],
      variants: [
        { namingOverrides: [] },
        { namingOverrides: [{ target: 'csharp', category: 'type_name', name: 'All' }] },
      ],
    });
    expect(typeOf(model, 'content')).toMatchObject({
      variants: [
        {
          namingOverrides: [{ target: 'go', category: 'variant_constructor', name: 'NewFailure' }],
        },
        {
          namingOverrides: [],
          type: {
            kind: TypeReferenceKind.array,
            namingOverrides: [
              { target: 'python', category: 'type_name', name: 'Content' },
              { target: 'ruby', category: 'type_name', name: 'Content' },
            ],
          },
        },
      ],
    });
    expect(typeOf(model, 'usage')).toMatchObject({
      kind: TypeReferenceKind.array,
      namingOverrides: [],
      items: {
        kind: TypeReferenceKind.union,
        namingOverrides: [{ target: 'java', category: 'type_name', name: 'UsageItems' }],
      },
    });
    expect(findCreate(model).responseType).toMatchObject({
      kind: TypeReferenceKind.union,
      namingOverrides: [{ target: 'go', category: 'model_name', name: 'StreamEvent' }],
    });
    expect(model.models.find(({ name }) => name === 'StartEvent')?.namingOverrides).toEqual([
      { target: 'go', category: 'model_name', name: 'StartEvent' },
    ]);
  });

  it('x-stainless-naming on an operation is OAS/ExtensionMisplaced', async () => {
    const spec = anthropicPlacementsSpec.replace(
      '    post:\n',
      '    post:\n      x-stainless-naming: { go: { method_name: Make } }\n',
    );
    const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(namingFindings(diagnostics)).toEqual([
      ['OAS/ExtensionMisplaced', 'warning', '/paths/~1blocks/post/x-stainless-naming'],
    ]);
  });

  it('reports an override that no type or union variant carries: a Note, or an Error when it names typescript', async () => {
    const spec = anthropicPlacementsSpec.replace(
      '    Turns: { type: object, properties: { value: { type: integer } } }\n',
      [
        '    Turns:',
        '      type: object',
        '      properties:',
        '        label: { type: string, x-stainless-naming: { go: { type_name: Label } } }',
        '        code: { type: string, x-stainless-naming: { node: { type_name: Code } } }',
        '',
      ].join('\n'),
    );
    const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(namingFindings(diagnostics)).toEqual([
      [
        'Config/NotYetHonoured',
        'error',
        '/components/schemas/Turns/properties/code/x-stainless-naming',
      ],
      [
        'Config/NotYetHonoured',
        'note',
        '/components/schemas/Turns/properties/label/x-stainless-naming',
      ],
    ]);
  });

  it('a declared model used as a $ref request body keeps its overrides on the model, with no Config/NotYetHonoured', async () => {
    const spec = anthropicPlacementsSpec
      .replace(
        "            schema: { $ref: '#/components/schemas/Block' }",
        "            schema: { $ref: '#/components/schemas/StartEvent' }",
      )
      .replace(
        '      x-stainless-naming: { go: { model_name: StartEvent } }\n',
        '      x-stainless-naming: { typescript: { type_name: Opening }, go: { model_name: Start } }\n',
      );
    const { model, diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
    expect(model.models.find(({ name }) => name === 'StartEvent')?.namingOverrides).toEqual([
      { target: 'typescript', category: 'type_name', name: 'Opening' },
      { target: 'go', category: 'model_name', name: 'Start' },
    ]);
  });

  it('reports the overrides of the one non-null entry of a union that collapses to it, never dropping them', async () => {
    const spec = anthropicPlacementsSpec.replace(
      '    Turns: { type: object, properties: { value: { type: integer } } }\n',
      [
        '    Turns:',
        '      type: object',
        '      properties:',
        '        part:',
        '          anyOf:',
        "            - $ref: '#/components/schemas/Failure'",
        '              x-stainless-naming: { typescript: { type_name: Piece } }',
        "            - type: 'null'",
        '        mode:',
        '          oneOf:',
        '            - { type: string, x-stainless-naming: { go: { type_name: Mode } } }',
        "            - type: 'null'",
        '',
      ].join('\n'),
    );
    const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(namingFindings(diagnostics)).toEqual([
      [
        'Config/NotYetHonoured',
        'error',
        '/components/schemas/Turns/properties/part/anyOf/0/x-stainless-naming',
      ],
      [
        'Config/NotYetHonoured',
        'note',
        '/components/schemas/Turns/properties/mode/oneOf/0/x-stainless-naming',
      ],
    ]);
  });

  it('reports an uncarried typescript override as a Note when typescript is not a generated target', async () => {
    const spec = anthropicPlacementsSpec.replace(
      '    Turns: { type: object, properties: { value: { type: integer } } }\n',
      [
        '    Turns:',
        '      type: object',
        '      properties:',
        '        label: { type: string, x-stainless-naming: { typescript: { type_name: Label } } }',
        '',
      ].join('\n'),
    );
    const generated = await buildInlineSdkModel(spec, blocksConfig);
    const notGenerated = await buildInlineSdkModel(spec, blocksConfig, []);
    const pointer = '/components/schemas/Turns/properties/label/x-stainless-naming';

    expect(namingFindings(generated.diagnostics)).toContainEqual([
      'Config/NotYetHonoured',
      'error',
      pointer,
    ]);
    expect(namingFindings(notGenerated.diagnostics)).toContainEqual([
      'Config/NotYetHonoured',
      'note',
      pointer,
    ]);
  });

  it("reports the overrides a normalizer V1 merge drops: the union's own at its schema, each entry's at the entry", async () => {
    const spec = anthropicPlacementsSpec.replace(
      '    Turns: { type: object, properties: { value: { type: integer } } }\n',
      [
        '    Turns:',
        '      type: object',
        '      properties:',
        '        choice:',
        '          anyOf:',
        "            - $ref: '#/components/schemas/Choice'",
        '              x-stainless-naming: { go: { type_name: GoPick } }',
        "            - $ref: '#/components/schemas/Other'",
        '              x-stainless-naming: { typescript: { type_name: Pick } }',
        '            - type: integer',
        '    Choice:',
        '      oneOf: [{ type: string }, { type: boolean }]',
        '      x-stainless-naming: { go: { type_name: GoChoice } }',
        '    Other:',
        '      oneOf: [{ type: number }, { type: array, items: { type: string } }]',
        '',
      ].join('\n'),
    );
    const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(namingFindings(diagnostics)).toEqual([
      [
        'Config/NotYetHonoured',
        'error',
        '/components/schemas/Turns/properties/choice/anyOf/1/x-stainless-naming',
      ],
      [
        'Config/NotYetHonoured',
        'note',
        '/components/schemas/Turns/properties/choice/anyOf/0/x-stainless-naming',
      ],
      ['Config/NotYetHonoured', 'note', '/components/schemas/Choice/x-stainless-naming'],
    ]);
  });

  it.each([
    ['before', ['pick', 'choice']],
    ['after', ['choice', 'pick']],
  ])(
    'a union V1 merges away is reported nowhere when a direct use carries its overrides, the direct use coming %s the merge',
    async (_order, propertyNames) => {
      const properties: Record<string, string[]> = {
        pick: ["        pick: { $ref: '#/components/schemas/Choice' }"],
        choice: [
          '        choice:',
          '          anyOf:',
          "            - $ref: '#/components/schemas/Choice'",
          '            - type: integer',
        ],
      };
      const spec = anthropicPlacementsSpec.replace(
        '    Turns: { type: object, properties: { value: { type: integer } } }\n',
        [
          '    Turns:',
          '      type: object',
          '      properties:',
          ...propertyNames.flatMap((name) => properties[name] ?? []),
          '    Choice:',
          '      oneOf: [{ type: string }, { type: boolean }]',
          '      x-stainless-naming: { go: { type_name: GoChoice } }',
          '',
        ].join('\n'),
      );
      const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

      expect(namingFindings(diagnostics)).toEqual([]);
    },
  );

  it('still reports the overrides of a union V1 merges away when no direct use carries them', async () => {
    const spec = anthropicPlacementsSpec.replace(
      '    Turns: { type: object, properties: { value: { type: integer } } }\n',
      [
        '    Turns:',
        '      type: object',
        '      properties:',
        '        choice:',
        '          anyOf:',
        "            - $ref: '#/components/schemas/Choice'",
        '            - type: integer',
        '    Choice:',
        '      oneOf: [{ type: string }, { type: boolean }]',
        '      x-stainless-naming: { go: { type_name: GoChoice } }',
        '',
      ].join('\n'),
    );
    const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(namingFindings(diagnostics)).toEqual([
      ['Config/NotYetHonoured', 'note', '/components/schemas/Choice/x-stainless-naming'],
    ]);
  });

  it('reports the overrides of a request body that $refs a component that is no model at that component, a node that exists', async () => {
    const spec = anthropicPlacementsSpec
      .replace(
        "            schema: { $ref: '#/components/schemas/Block' }",
        "            schema: { $ref: '#/components/schemas/StopEvent' }",
      )
      .replace(
        '    StopEvent: { type: object, properties: { reason: { type: string } } }\n',
        [
          '    StopEvent:',
          '      type: object',
          '      x-stainless-naming: { typescript: { type_name: Halt } }',
          '      properties: { reason: { type: string } }',
          '',
        ].join('\n'),
      );
    const { diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(namingFindings(diagnostics)).toContainEqual([
      'Config/NotYetHonoured',
      'error',
      '/components/schemas/StopEvent/x-stainless-naming',
    ]);
    expect(
      namingFindings(diagnostics).filter(([, , pointer]) => pointer.startsWith('/paths/')),
    ).toEqual([]);
  });

  it('a request body that $refs a bare $ref to a declared model leaves its overrides on the model', async () => {
    const spec = anthropicPlacementsSpec
      .replace(
        "            schema: { $ref: '#/components/schemas/Block' }",
        "            schema: { $ref: '#/components/schemas/StartAlias' }",
      )
      .replace(
        '      x-stainless-naming: { go: { model_name: StartEvent } }\n',
        '      x-stainless-naming: { typescript: { type_name: Opening } }\n',
      )
      .replace(
        '    StopEvent:',
        "    StartAlias: { $ref: '#/components/schemas/StartEvent' }\n    StopEvent:",
      );
    const { model, diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
    expect(model.models.find(({ name }) => name === 'StartEvent')?.namingOverrides).toEqual([
      { target: 'typescript', category: 'type_name', name: 'Opening' },
    ]);
  });
});

/** A `blocks.create` body whose properties reach components by `$ref` (M2a task 9). */
const referencedBodySpec = `openapi: 3.0.3
info: { title: Referenced, version: 1.0.0 }
paths:
  /blocks:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              x-stainless-skip: [ruby]
              properties:
                region:
                  allOf: [{ $ref: '#/components/schemas/GoRegion' }]
                  x-stainless-skip: [python]
                flag: { $ref: '#/components/schemas/Flag' }
                start: { $ref: '#/components/schemas/StartEvent' }
      responses: { '200': { description: OK. } }
components:
  schemas:
    GoRegion: { type: string, x-stainless-model-only: [go] }
    Flag: { type: boolean, deprecated: true, x-stainless-deprecation-message: Gone. }
    StartEvent:
      type: object
      deprecated: true
      x-stainless-deprecation-message: Model.
      properties: { type: { type: string } }
`;

describe('SchemaExtensionService.readUseExtensions (M2a task 9; F7, F8)', () => {
  it("unites the use's and the component's excluded targets, each resolved alone, with no Unsupported/SkipAndOnly", async () => {
    const { model, diagnostics } = await buildInlineSdkModel(referencedBodySpec, blocksConfig);
    const region = findCreate(model).parameters.find(({ wireName }) => wireName === 'region');

    expect(region?.excludedTargets).toEqual(
      expect.arrayContaining(['typescript', 'python', 'ruby']),
    );
    expect(region?.excludedTargets).not.toContain('go');
    expect(diagnostics.map(({ code }) => code)).not.toContain('Unsupported/SkipAndOnly');
  });

  it('applies an undeclared component deprecation to the property, and stops at a declared model', async () => {
    const { model } = await buildInlineSdkModel(referencedBodySpec, blocksConfig);
    const { parameters } = findCreate(model);

    expect(parameters.find(({ wireName }) => wireName === 'flag')?.deprecation).toEqual({
      defaultMessage: 'Gone.',
      byTarget: [],
    });
    expect(parameters.find(({ wireName }) => wireName === 'flag')?.excludedTargets).toEqual([
      'ruby',
    ]);
    expect(parameters.find(({ wireName }) => wireName === 'start')?.deprecation).toBeNull();
  });

  it("leaves a path parameter's deprecation out of the model, as its typescript skip (fix round 1, I3)", async () => {
    const spec = `openapi: 3.0.3
info: { title: Paths, version: 1.0.0 }
paths:
  /accounts/{account_id}/blocks/{block_id}:
    post:
      parameters:
        - name: account_id
          in: path
          required: true
          schema: { type: string, deprecated: true, x-stainless-deprecation-message: Gone. }
        - { name: block_id, in: path, required: true, schema: { type: string } }
      responses: { '200': { description: OK. } }
`;
    const config = blocksConfig.replace(
      'post /blocks',
      'post /accounts/{account_id}/blocks/{block_id}',
    );
    const { model } = await buildInlineSdkModel(spec, config);
    const accountId = findCreate(model).parameters.find(
      ({ wireName }) => wireName === 'account_id',
    );

    expect(accountId?.isPositional).toBe(false);
    expect(accountId?.deprecation).toBeNull();
  });

  it('applies a component used by a property and a response root at the property, while the scan keeps its Error there (fix round 1, minor 5)', async () => {
    const spec = `openapi: 3.0.3
info: { title: Flags, version: 1.0.0 }
paths:
  /blocks:
    post:
      requestBody:
        content:
          application/json:
            schema: { type: object, properties: { flag: { $ref: '#/components/schemas/Flag' } } }
      responses:
        '200':
          description: OK.
          content: { application/json: { schema: { $ref: '#/components/schemas/Flag' } } }
components:
  schemas:
    Flag: { type: boolean, deprecated: true, x-stainless-deprecation-message: Gone. }
`;
    const { model, diagnostics } = await buildInlineSdkModel(spec, blocksConfig);

    expect(
      findCreate(model).parameters.find(({ wireName }) => wireName === 'flag')?.deprecation,
    ).toEqual({ defaultMessage: 'Gone.', byTarget: [] });
    expect(
      diagnostics
        .filter(({ code }) => code === 'Config/NotYetHonoured')
        .map(({ location }) => location.spec?.jsonPointer),
    ).toEqual(['/components/schemas/Flag/x-stainless-deprecation-message']);
  });

  it("reports a union component's skip and deprecation that normalizer V1 merges away (fix round 1, C1b)", async () => {
    const spec = `openapi: 3.0.3
info: { title: Merge, version: 1.0.0 }
paths:
  /blocks:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                value:
                  anyOf:
                    - { $ref: '#/components/schemas/Text' }
                    - { $ref: '#/components/schemas/Scalar' }
      responses: { '200': { description: OK. } }
components:
  schemas:
    Text: { type: object, properties: { text: { type: string } } }
    Scalar:
      oneOf: [{ type: integer }, { type: boolean }]
      x-stainless-skip: true
      deprecated: true
      x-stainless-deprecation-message: Gone.
`;
    const { diagnostics } = await buildInlineSdkModel(spec, `edition: 2026-02-23\n${blocksConfig}`);

    expect(
      diagnostics
        .filter(({ code }) => code === 'Config/NotYetHonoured')
        .map(({ severity, location }) => [severity, location.spec?.jsonPointer]),
    ).toEqual([
      ['error', '/components/schemas/Scalar/x-stainless-skip'],
      ['error', '/components/schemas/Scalar/x-stainless-deprecation-message'],
    ]);
  });

  it('reports only what the V1 merge drops, once per key, beside a response-root Error (fix round 3, N2, N3)', async () => {
    const spec = `openapi: 3.0.3
info: { title: Merge, version: 1.0.0 }
paths:
  /blocks:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                value:
                  anyOf:
                    - { $ref: '#/components/schemas/Text' }
                    - { $ref: '#/components/schemas/Shared' }
                    - { $ref: '#/components/schemas/Quiet' }
                    - { $ref: '#/components/schemas/NoFlag' }
      responses:
        '200':
          description: OK.
          content: { application/json: { schema: { $ref: '#/components/schemas/Shared' } } }
components:
  schemas:
    Text: { type: object, properties: { text: { type: string } } }
    Shared:
      oneOf: [{ type: integer }, { type: boolean }]
      x-stainless-skip: [go]
    Quiet:
      oneOf: [{ type: number }, { type: 'null' }, { type: string }]
      x-stainless-skip: false
      deprecated: true
    NoFlag:
      oneOf: [{ type: array, items: { type: string } }, { type: object }]
      x-stainless-skip: [go]
      x-stainless-deprecation-message: No flag.
`;
    const { diagnostics } = await buildInlineSdkModel(spec, `edition: 2026-02-23\n${blocksConfig}`);

    expect(
      diagnostics
        .filter(({ code }) => code === 'Config/NotYetHonoured')
        .map(({ location }) => location.spec?.jsonPointer),
    ).toEqual([
      '/components/schemas/Shared/x-stainless-skip',
      '/components/schemas/NoFlag/x-stainless-skip',
    ]);
  });

  it('reports no Error for an empty skip list the V1 merge drops (fix round 4)', async () => {
    const spec = `openapi: 3.0.3
info: { title: Merge, version: 1.0.0 }
paths:
  /blocks:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                value:
                  anyOf:
                    - { $ref: '#/components/schemas/Text' }
                    - { $ref: '#/components/schemas/Empty' }
      responses: { '200': { description: OK. } }
components:
  schemas:
    Text: { type: object, properties: { text: { type: string } } }
    Empty:
      oneOf: [{ type: integer }, { type: boolean }]
      x-stainless-skip: []
      deprecated: true
      x-stainless-deprecation-message: Gone.
`;
    const { diagnostics } = await buildInlineSdkModel(
      spec,
      `edition: 2026-02-23
${blocksConfig}`,
    );

    expect(
      diagnostics
        .filter(({ code }) => code === 'Config/NotYetHonoured')
        .map(({ location }) => location.spec?.jsonPointer),
    ).toEqual(['/components/schemas/Empty/x-stainless-deprecation-message']);
  });
});
