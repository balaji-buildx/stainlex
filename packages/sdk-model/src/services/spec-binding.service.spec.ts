import type { IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/**
 * Writes a spec with `/accounts` (get and post) and `/accounts/{id}` (get), each operation carrying
 * the extensions given.
 *
 * @param listExtension - YAML lines added to `get /accounts`.
 * @param createExtension - YAML lines added to `post /accounts`.
 * @param retrieveExtension - YAML lines added to `get /accounts/{id}`.
 * @returns the spec text.
 */
function accountsSpec(listExtension = '', createExtension = '', retrieveExtension = ''): string {
  return `openapi: 3.0.3
info: { title: Accounts, version: 1.0.0 }
paths:
  /accounts:
    get:
${listExtension}      responses: { '200': { description: OK } }
    post:
${createExtension}      responses: { '200': { description: OK } }
  /accounts/{id}:
    get:
${retrieveExtension}      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      responses: { '200': { description: OK } }
`;
}

/**
 * Writes a config with an `accounts` resource of these methods.
 *
 * @param methodLines - YAML method entries, each indented under `methods`.
 * @param extra - YAML lines added at the top level.
 * @returns the config text.
 */
function accountsConfig(methodLines: readonly string[], extra = ''): string {
  return `organization: { name: acme }
environments: { production: https://api.acme.example }
resources:
  accounts:
    methods:
${methodLines.map((line) => `      ${line}`).join('\n')}
${extra}`;
}

/** The findings of these codes, in the order they were raised. */
function findingsOf(diagnostics: readonly IDiagnostic[], prefix: string): IDiagnostic[] {
  return diagnostics.filter(({ code }) => code.startsWith(prefix));
}

describe('SpecBindingService: x-stainless-method (F6, F8)', () => {
  it('f8-acceptance-2: x-stainless-method accounts.list on a configured operation raises exactly one Method/XStainlessAlreadyConfigured and the config binding is used', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      accountsSpec('      x-stainless-method: accounts.list\n'),
      accountsConfig(['list: get /accounts']),
    );
    expect(findingsOf(diagnostics, 'Method/XStainless').map(({ code }) => code)).toEqual([
      'Method/XStainlessAlreadyConfigured',
    ]);
    expect(model.resources[0]?.methods.map(({ name, path }) => `${name} ${path}`)).toEqual([
      'list /accounts',
    ]);
  });

  it("the x-stainless-method deprecated beats the operation's own deprecation, which is read when the mapping sets none", async () => {
    const operation =
      '      deprecated: true\n      x-stainless-deprecation-message: Use search.\n';
    const mapped = await buildInlineSdkModel(
      accountsSpec(
        '',
        `${operation}      x-stainless-method: { path: accounts.create, deprecated: Use find. }\n`,
      ),
      accountsConfig(['retrieve: get /accounts/{id}']),
    );
    const unmapped = await buildInlineSdkModel(
      accountsSpec('', `${operation}      x-stainless-method: accounts.create\n`),
      accountsConfig(['retrieve: get /accounts/{id}']),
    );

    expect(mapped.model.resources[0]?.methods[1]?.deprecation).toEqual({
      defaultMessage: 'Use find.',
      byTarget: [],
    });
    expect(unmapped.model.resources[0]?.methods[1]?.deprecation).toEqual({
      defaultMessage: 'Use search.',
      byTarget: [],
    });
  });

  it('binds an operation from the spec side after the configured methods, and counts it as configured', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      accountsSpec('', '      x-stainless-method: { path: accounts.create, deprecated: Old }\n'),
      accountsConfig(['retrieve: get /accounts/{id}']),
    );
    expect(
      model.resources[0]?.methods.map(({ name, httpMethod }) => `${name} ${httpMethod}`),
    ).toEqual(['retrieve get', 'create post']);
    expect(model.resources[0]?.methods[1]?.deprecation?.defaultMessage).toBe('Old');
    expect(model.configuredEndpointCount).toBe(2);
    expect(findingsOf(diagnostics, 'Endpoint/NotConfigured')).toHaveLength(1);
    expect(findingsOf(diagnostics, 'Method/')).toEqual([]);
  });

  it('skips the second operation with the same x-stainless-method value as Method/XStainlessDuplicate', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      accountsSpec(
        '      x-stainless-method: accounts.fetch\n',
        '',
        '      x-stainless-method: accounts.fetch\n',
      ),
      accountsConfig(['create: post /accounts']),
    );
    const duplicates = findingsOf(diagnostics, 'Method/XStainlessDuplicate');
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]?.location.spec?.line).toBe(12);
    expect(model.resources[0]?.methods.map(({ name, path }) => `${name} ${path}`)).toEqual([
      'create /accounts',
      'fetch /accounts',
    ]);
  });

  it.each([
    ['a single name', 'accounts', 'Method/XStainlessInvalidSyntax'],
    ['a mapping without a path', '{ deprecated: Old }', 'Method/XStainlessInvalidSyntax'],
    [
      'a key of the wrong shape',
      '{ path: accounts.fetch, document: yes please }',
      'Method/XStainlessInvalidSyntax',
    ],
    ['a resource the config lacks', 'cards.list', 'Method/XStainlessInvalid'],
    ['$shared, which holds no methods', '$shared.list', 'Method/XStainlessInvalid'],
    [
      'an endpoint of its own',
      '{ path: accounts.fetch, endpoint: get /accounts }',
      'Method/XStainlessInvalid',
    ],
  ])('ignores %s with %s', async (_label, value, code) => {
    const { model, diagnostics } = await buildInlineSdkModel(
      accountsSpec(`      x-stainless-method: ${value}\n`),
      accountsConfig(['create: post /accounts']),
    );
    expect(findingsOf(diagnostics, 'Method/XStainless').map((finding) => finding.code)).toEqual([
      code,
    ]);
    expect(model.resources[0]?.methods.map(({ name }) => name)).toEqual(['create']);
  });

  it('binds a client method from the spec side when the config has no $client', async () => {
    const { model } = await buildInlineSdkModel(
      accountsSpec('', '', '      x-stainless-method: $client.health\n'),
      accountsConfig(['create: post /accounts']),
    );
    expect(model.client.methods.map(({ name, path }) => `${name} ${path}`)).toEqual([
      'health /accounts/{id}',
    ]);
  });

  it('reports an annotated endpoint also in unspecified_endpoints as both specified and unspecified', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      accountsSpec('      x-stainless-method: accounts.list\n'),
      accountsConfig(['create: post /accounts'], 'unspecified_endpoints:\n  - get /accounts\n'),
    );
    expect(findingsOf(diagnostics, 'Endpoint/BothSpecifiedAndUnspecified')).toHaveLength(1);
  });
});

describe('SpecBindingService: config versus spec (F8)', () => {
  const securitySpec = (auth: string): string => `openapi: 3.0.3
info: { title: Auth, version: 1.0.0 }
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
${auth}paths:
  /accounts:
    get:
      responses: { '200': { description: OK } }
`;
  const securityConfig = (schemes: string): string => `organization: { name: acme }
environments: { production: https://api.acme.example }
client_settings:
  opts:
    token: { type: string, auth: { security_scheme: BearerAuth } }
${schemes}resources:
  accounts:
    methods:
      list: get /accounts
`;

  it('reads x-stainless-auth from components.securitySchemes', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      securitySpec('      x-stainless-auth: { scheme_keyword: Token }\n'),
      securityConfig(''),
    );
    expect(model.client.securitySchemes[0]).toMatchObject({
      authKeyword: 'Token',
      isBase64Disabled: false,
    });
    expect(findingsOf(diagnostics, 'OAS/')).toEqual([]);
  });

  it('lets the config security_schemes x-stainless-auth win, with OAS/ExtensionOverriddenByConfig', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      securitySpec('      x-stainless-auth: { scheme_keyword: Token }\n'),
      securityConfig(
        'security_schemes:\n  BearerAuth:\n    x-stainless-auth: { scheme_keyword: Key }\n',
      ),
    );
    expect(model.client.securitySchemes[0]?.authKeyword).toBe('Key');
    expect(findingsOf(diagnostics, 'OAS/ExtensionOverriddenByConfig')).toHaveLength(1);
  });

  it('reads the config x-stainless-auth alone without a finding', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      securitySpec(''),
      securityConfig(
        'security_schemes:\n  BearerAuth:\n    x-stainless-auth: { disable_base64: true }\n',
      ),
    );
    expect(model.client.securitySchemes[0]).toMatchObject({
      authKeyword: null,
      isBase64Disabled: true,
    });
    expect(findingsOf(diagnostics, 'OAS/')).toEqual([]);
  });

  it('reports a model declared in the config and by x-stainless-model as Model/DuplicateDefinition', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      `openapi: 3.0.3
info: { title: Models, version: 1.0.0 }
components:
  schemas:
    Account:
      type: object
      x-stainless-model: accounts.account
      properties: { id: { type: string } }
paths:
  /accounts:
    get:
      responses:
        '200':
          description: OK
          content: { application/json: { schema: { $ref: '#/components/schemas/Account' } } }
`,
      accountsConfig(['list: get /accounts'], '').replace(
        '    methods:',
        "    models:\n      account: '#/components/schemas/Account'\n    methods:",
      ),
    );
    expect(findingsOf(diagnostics, 'Model/DuplicateDefinition')).toHaveLength(1);
    expect(model.models.map(({ name }) => name)).toEqual(['Account']);
  });

  it('reports a model the config declares under the same name for another schema as Model/DuplicateName', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      `openapi: 3.0.3
info: { title: Models, version: 1.0.0 }
components:
  schemas:
    Account:
      type: object
      properties: { id: { type: string } }
    LegacyAccount:
      type: object
      x-stainless-model: accounts.account
      properties: { name: { type: string } }
paths:
  /accounts:
    get:
      responses:
        '200':
          description: OK
          content: { application/json: { schema: { $ref: '#/components/schemas/Account' } } }
`,
      accountsConfig(['list: get /accounts'], '').replace(
        '    methods:',
        "    models:\n      account: '#/components/schemas/Account'\n    methods:",
      ),
    );
    expect(findingsOf(diagnostics, 'Model/Duplicate').map(({ code }) => code)).toEqual([
      'Model/DuplicateName',
    ]);
    expect(model.models.map(({ name }) => name)).toEqual(['Account']);
  });

  it('reports a config x-stainless-auth for a scheme the spec lacks, and for one no option supplies', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      securitySpec(''),
      securityConfig(
        [
          'security_schemes:',
          '  Missing:',
          '    x-stainless-auth: { scheme_keyword: Key }',
          '  BearerAuth:',
          '    x-stainless-auth: { scheme_keyword: Token }',
          '',
        ].join('\n'),
      ).replace('auth: { security_scheme: BearerAuth }', 'read_env: ACME_TOKEN'),
    );
    expect(
      diagnostics
        .filter(
          ({ code }) => code === 'Security/SchemeNotFound' || code === 'Config/NotYetHonoured',
        )
        .map(({ code, location }) => [code, location.config?.keyPath]),
    ).toEqual([
      ['Security/SchemeNotFound', 'security_schemes.Missing.x-stainless-auth'],
      ['Config/NotYetHonoured', 'security_schemes.BearerAuth.x-stainless-auth'],
    ]);
  });
});

describe('SpecBindingService: findings of spec-declared methods (F8)', () => {
  it('raises no unread-key finding for an annotation the config wins', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      accountsSpec('      x-stainless-method: { path: accounts.list, paginated: true }\n'),
      accountsConfig(['list: get /accounts']),
    );
    expect(
      diagnostics.filter(({ code }) => /^Config\/(?:NotYetHonoured|UndocumentedKey)$/.test(code)),
    ).toEqual([]);
    expect(findingsOf(diagnostics, 'Method/XStainless').map(({ code }) => code)).toEqual([
      'Method/XStainlessAlreadyConfigured',
    ]);
  });

  it('locates Parameter/NotFound at the annotation key, not at a config key that does not exist', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      accountsSpec(
        '',
        '',
        '      x-stainless-method: { path: accounts.fetch, positional_params: [nope] }\n',
      ),
      accountsConfig(['create: post /accounts']),
    );
    const [notFound] = findingsOf(diagnostics, 'Parameter/NotFound');
    expect(notFound?.location.config).toBeNull();
    expect(notFound?.location.spec?.jsonPointer).toBe(
      '/paths/~1accounts~1{id}/get/x-stainless-method/positional_params/0',
    );
  });

  it('locates Method/BodyRootParamUnnamed at the annotation', async () => {
    const createExtension = [
      '      x-stainless-method: accounts.batch',
      '      requestBody:',
      '        content: { application/json: { schema: { type: array, items: { type: string } } } }',
      '',
    ].join('\n');
    const { diagnostics } = await buildInlineSdkModel(
      accountsSpec('', createExtension),
      accountsConfig(['retrieve: get /accounts/{id}']),
    );
    const [unnamed] = findingsOf(diagnostics, 'Method/BodyRootParamUnnamed');
    expect(unnamed?.location.spec?.jsonPointer).toBe('/paths/~1accounts/post/x-stainless-method');
  });
});
