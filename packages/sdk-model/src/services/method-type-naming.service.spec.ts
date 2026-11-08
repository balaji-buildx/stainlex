import { describe, expect, it } from 'vitest';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** An object response with one property, as YAML lines under the operation. */
const objectResponse = [
  '      responses:',
  "        '200':",
  '          description: OK.',
  '          content:',
  '            application/json:',
  '              schema: { type: object, properties: { id: { type: string } } }',
].join('\n');

/**
 * Writes a JSON request body with one property.
 *
 * @param extraKeys - more schema keys, each written `, key: value`.
 * @returns the YAML lines under the operation.
 */
function requestBody(extraKeys: string): string {
  return [
    '      requestBody:',
    '        content:',
    '          application/json:',
    `            schema: { type: object, properties: { name: { type: string } }${extraKeys} }`,
  ].join('\n');
}

/**
 * Writes a spec of `post /<path>` endpoints, each taking a body and returning an object.
 *
 * @param paths - the paths, without their leading slash.
 * @param extraBodyKeys - more request-body schema keys.
 * @returns the spec.
 */
function specWithPosts(paths: readonly string[], extraBodyKeys = ''): string {
  return [
    'openapi: 3.0.3',
    'info: { title: Naming API, version: 1.0.0 }',
    'paths:',
    ...paths.flatMap((path) => [
      `  /${path}:`,
      '    post:',
      requestBody(extraBodyKeys),
      objectResponse,
    ]),
    'components:',
    '  schemas:',
    '    AccountCreateParams: { type: object, properties: { other: { type: integer } } }',
    '',
  ].join('\n');
}

/**
 * Writes a config.
 *
 * @param resourcesYaml - the `resources:` body, already indented.
 * @returns the config.
 */
function configWith(resourcesYaml: string): string {
  return `organization: { name: acme }\nenvironments: { production: https://x.example }\nreadme: {}\nresources:\n${resourcesYaml}`;
}

const accountsCreate = '  accounts:\n    methods:\n      create: post /accounts\n';

describe('MethodTypeNamingService', () => {
  it('names params and response types <Resource><Method>Params and <Resource><Method>Response', async () => {
    const { model } = await buildInlineSdkModel(
      specWithPosts(['accounts']),
      configWith(accountsCreate),
    );
    const [method] = model.resources[0]?.methods ?? [];

    expect([method?.paramsTypeName, method?.responseTypeName]).toEqual([
      'AccountCreateParams',
      'AccountCreateResponse',
    ]);
  });

  it("standalone_api keeps the resource's own name and drops its ancestors, even under use_namespace_in_type_names", async () => {
    const { model } = await buildInlineSdkModel(
      specWithPosts(['universal']),
      configWith(
        [
          '  classifications:',
          '    subresources:',
          '      universal:',
          '        standalone_api: true',
          '        use_namespace_in_type_names: true',
          '        methods:',
          '          create: post /universal',
          '',
        ].join('\n'),
      ),
    );
    const [method] = model.resources[0]?.subresources[0]?.methods ?? [];

    expect([method?.paramsTypeName, method?.responseTypeName]).toEqual([
      'UniversalCreateParams',
      'UniversalCreateResponse',
    ]);
  });

  it('names the inline item of an array response <Response>Item, a member of the response type', async () => {
    const spec = [
      'openapi: 3.0.3',
      'info: { title: Naming API, version: 1.0.0 }',
      'paths:',
      '  /scans:',
      '    get:',
      '      responses:',
      "        '200':",
      '          description: OK.',
      '          content:',
      '            application/json:',
      '              schema:',
      '                type: array',
      '                items: { type: object, properties: { id: { type: string } } }',
      '',
    ].join('\n');
    const { model } = await buildInlineSdkModel(
      spec,
      configWith('  scans:\n    methods:\n      list: get /scans\n'),
    );
    const [method] = model.resources[0]?.methods ?? [];

    expect(method?.responseTypeName).toBe('ScanListResponse');
    expect(method?.responseType).toMatchObject({
      kind: TypeReferenceKind.array,
      items: {
        kind: TypeReferenceKind.object,
        nestedName: { parentNames: ['ScanListResponse'], name: 'ScanListResponseItem' },
      },
    });
  });

  it('x-stainless-param names the params type', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      specWithPosts(['accounts'], ', x-stainless-param: NewAccount'),
      configWith(accountsCreate),
    );

    expect(model.resources[0]?.methods[0]?.paramsTypeName).toBe('NewAccount');
    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
  });

  it('x-stainless-param: false is not honoured yet, so it is reported rather than ignored', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      specWithPosts(['accounts'], ', x-stainless-param: false'),
      configWith(accountsCreate),
    );
    const notHonoured = diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured');

    expect(model.resources[0]?.methods[0]?.paramsTypeName).toBe('AccountCreateParams');
    expect(notHonoured.map(({ message }) => message)).toEqual([
      'x-stainless-param is not honoured yet (F8 (phase 2)); it would change the typescript output, which must match Stainless.',
    ]);
  });

  it('an inferred name a declared model has is Model/GeneratedNameClash', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      specWithPosts(['accounts']),
      configWith(
        '  accounts:\n    models: { account_create_params: AccountCreateParams }\n    methods:\n      create: post /accounts\n',
      ),
    );
    const clashes = diagnostics.filter(({ code }) => code === 'Model/GeneratedNameClash');

    expect(clashes.map(({ message }) => message)).toEqual([
      'The params type of accounts.create is named AccountCreateParams, which a declared model already is.',
    ]);
  });

  it('two inferred names alike are Name/Collision, and the later gets the next free suffix', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      specWithPosts(['accounts', 'account']),
      configWith(`${accountsCreate}  account:\n    methods:\n      create: post /account\n`),
    );
    const collisions = diagnostics.filter(({ code }) => code === 'Name/Collision');

    expect(model.resources.map(({ methods }) => methods[0]?.paramsTypeName)).toEqual([
      'AccountCreateParams',
      'AccountCreateParams2',
    ]);
    expect(collisions.map(({ severity }) => severity)).toEqual(['warning', 'warning']);
  });

  it('a name that cannot start a type is Schema/CannotInferName with a placeholder', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      specWithPosts(['accounts']),
      configWith("  '3ds':\n    methods:\n      2fa: post /accounts\n"),
    );
    const [method] = model.resources[0]?.methods ?? [];

    expect([method?.paramsTypeName, method?.responseTypeName]).toEqual([
      'UnnamedParams',
      'UnnamedResponse',
    ]);
    expect(diagnostics.filter(({ code }) => code === 'Schema/CannotInferName')).toHaveLength(2);
  });

  it('two properties alike in snake_case are Schema/PropertyNameCollision', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      specWithPosts(['accounts']).replace(
        'properties: { name: { type: string } }',
        'properties: { fooBar: { type: string }, foo_bar: { type: string } }',
      ),
      configWith(accountsCreate),
    );
    const collisions = diagnostics.filter(({ code }) => code === 'Schema/PropertyNameCollision');

    expect(collisions.map(({ message }) => message)).toEqual([
      'The properties fooBar and foo_bar are both foo_bar in snake_case, so a target that cases them cannot tell them apart.',
    ]);
  });

  it('a request body that copies a declared model keeps its fields and its params type', async () => {
    const { model } = await buildInlineSdkModel(
      specWithPosts(['accounts']).replace(
        '    AccountCreateParams:',
        '    Named: { type: object, properties: { name: { type: string } } }\n    AccountCreateParams:',
      ),
      configWith(
        '  accounts:\n    models: { named: Named }\n    methods:\n      create: post /accounts\n',
      ),
    );
    const [method] = model.resources[0]?.methods ?? [];

    expect(method?.paramsTypeName).toBe('AccountCreateParams');
    expect(method?.parameters.map(({ wireName }) => wireName)).toEqual(['name']);
    expect(method?.unmodelledShapes).toEqual([]);
  });
});
