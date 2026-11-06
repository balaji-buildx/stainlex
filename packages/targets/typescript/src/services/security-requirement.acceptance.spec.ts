import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import {
  DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnostic,
  diagnosticCatalogue,
} from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';

const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-security-requirement-'));

/** One build of the one-operation spec the security requirement specs share. */
interface IRequirementVariant {
  /** The spec's root `security` line, or `undefined` for none. */
  rootSecurity?: string;
  /** The operation's own `security` line, or `undefined` to inherit the root list. */
  operationSecurity?: string;
  /** The `client_settings.opts` entries, each indented four spaces. */
  options: readonly string[];
  /** Whether the method sits on the client (`$client`) rather than in a resource. */
  isClientMethod?: boolean;
  /** How many like operations the `pings` resource has (`list`, `list2`, ...); 1 by default. */
  operationCount?: number;
}

/** One build: its SDK model and the diagnostics the build raised. */
interface IRequirementBuild {
  model: ISdkModel;
  diagnostics: readonly IDiagnostic[];
}

const tokenOption = '    token: { type: string, auth: { security_scheme: BearerAuth } }';
const keyOption = '    key: { type: string, auth: { security_scheme: KeyAuth } }';
const emailOption = '    email: { type: string, auth: { security_scheme: EmailAuth } }';
const digestOptions = [
  '    user: { type: string, auth: { security_scheme: DigestAuth, role: username } }',
  '    pass: { type: string, auth: { security_scheme: DigestAuth, role: password } }',
];

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Builds the SDK model of a one-method spec with three header schemes and a variant's security
 * lists and options, through the real pipeline.
 *
 * @param variant - the security lists and the options.
 * @returns the SDK model.
 */
async function buildModel(variant: IRequirementVariant): Promise<ISdkModel> {
  return (await buildWithDiagnostics(variant)).model;
}

/**
 * Builds the SDK model of a variant and keeps the diagnostics the build raised.
 *
 * @param variant - the security lists and the options.
 * @returns the SDK model and the diagnostics.
 */
async function buildWithDiagnostics(variant: IRequirementVariant): Promise<IRequirementBuild> {
  const directory = mkdtempSync(join(temporaryDirectory, 'build-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  const suffixes = Array.from({ length: variant.operationCount ?? 1 }, (_, index) =>
    index === 0 ? '' : String(index + 1),
  );
  writeFileSync(
    specPath,
    [
      'openapi: 3.0.3',
      'info: { title: Pings, version: 1.0.0 }',
      'components:',
      '  securitySchemes:',
      '    BearerAuth: { type: http, scheme: bearer }',
      '    KeyAuth: { type: apiKey, in: header, name: X-Api-Key }',
      '    EmailAuth: { type: apiKey, in: header, name: X-Auth-Email }',
      '    DigestAuth: { type: http, scheme: digest }',
      ...(variant.rootSecurity === undefined ? [] : [`security: ${variant.rootSecurity}`]),
      'paths:',
      ...suffixes.flatMap((suffix) => [
        `  /pings${suffix}:`,
        '    get:',
        ...(variant.operationSecurity === undefined
          ? []
          : [`      security: ${variant.operationSecurity}`]),
        '      responses: { "204": { description: Pong. } }',
      ]),
      '',
    ].join('\n'),
  );
  writeFileSync(
    configPath,
    [
      'organization: { name: acme }',
      'environments: { production: https://api.acme.example }',
      ...(variant.options.length === 0 ? [] : ['client_settings:', '  opts:', ...variant.options]),
      'targets:',
      '  typescript: { package_name: acme }',
      'resources:',
      ...(variant.isClientMethod === true
        ? ['  $client:', '    methods:', '      ping: get /pings']
        : [
            '  pings:',
            '    methods:',
            ...suffixes.map((suffix) => `      list${suffix}: get /pings${suffix}`),
          ]),
      '',
    ].join('\n'),
  );
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(configPath, collector);
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [specPath],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the security requirement fixture did not load');
  }
  const model = sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: ['typescript'], generatedTargets: ['typescript'] },
      reservedTypeNames: ['Array', 'Record'],
    },
    collector,
  );
  return { model, diagnostics: collector.list() };
}

/**
 * Lists the security shapes the TypeScript writer refuses a model with.
 *
 * @param model - the SDK model.
 * @returns the `missingCredentialOption` shapes.
 */
function listSecurityShapes(model: ISdkModel): IUnwritableShape[] {
  return typeScriptWriter
    .findUnwritableShapes(model)
    .filter(({ kind }) => kind === UnwritableShapeKind.missingCredentialOption);
}

describe('a client that supplies no credential an operation requires (F11)', () => {
  it('refuses a spec requiring bearer when no option is bound, naming the operation and the scheme', async () => {
    const model = await buildModel({ rootSecurity: '[{ BearerAuth: [] }]', options: [] });

    const [shape, ...others] = listSecurityShapes(model);

    expect(others).toEqual([]);
    expect(shape?.owner).toBe('F11 (M2)');
    expect(shape?.description).toContain('pings.list');
    expect(shape?.description).toContain('BearerAuth');
    expect(shape?.description).toContain('security_scheme');
    expect(shape?.description).toContain('1 operation(s)');
    expect(shape?.specPointer).toBe('/paths/~1pings/get');
    expect(shape?.configKeyPath).toBe('client_settings.opts');
  });

  it('counts every operation but names only the first three as examples', async () => {
    const model = await buildModel({
      rootSecurity: '[{ BearerAuth: [] }]',
      options: [],
      operationCount: 5,
    });

    const [shape, ...others] = listSecurityShapes(model);

    expect(others).toEqual([]);
    expect(shape?.description).toContain('5 operation(s)');
    expect(shape?.description).toContain(
      'for example method pings.list (one of: BearerAuth); method pings.list2 (one of: BearerAuth); method pings.list3 (one of: BearerAuth).',
    );
    expect(shape?.description).not.toContain('pings.list4');
  });

  it('names each scheme with no option once across many operations', async () => {
    const model = await buildModel({
      rootSecurity: '[{ KeyAuth: [], EmailAuth: [] }, { BearerAuth: [] }]',
      options: [],
      operationCount: 4,
    });

    const [shape, ...others] = listSecurityShapes(model);

    expect(others).toEqual([]);
    expect(shape?.description).toContain(
      'Schemes with no option: KeyAuth, EmailAuth, BearerAuth. Bind',
    );
  });

  it('refuses a method on the client the same way', async () => {
    const model = await buildModel({
      rootSecurity: '[{ BearerAuth: [] }]',
      options: [],
      isClientMethod: true,
    });

    expect(listSecurityShapes(model)[0]?.description).toContain('client.ping');
  });

  it('builds the same spec once an option is bound to the scheme', async () => {
    const model = await buildModel({
      rootSecurity: '[{ BearerAuth: [] }]',
      options: [tokenOption],
    });

    expect(listSecurityShapes(model)).toEqual([]);
  });

  it('refuses an operation whose own security replaces a root list the options satisfy', async () => {
    const model = await buildModel({
      rootSecurity: '[{ BearerAuth: [] }]',
      operationSecurity: '[{ KeyAuth: [] }]',
      options: [tokenOption],
    });

    expect(listSecurityShapes(model)[0]?.description).toContain('KeyAuth');
  });

  it('does not refuse an operation that lists no authentication as an alternative', async () => {
    const model = await buildModel({
      rootSecurity: '[{ BearerAuth: [] }]',
      operationSecurity: '[{ BearerAuth: [] }, {}]',
      options: [],
    });

    expect(listSecurityShapes(model)).toEqual([]);
  });

  it('does not refuse an operation whose own security is an empty list', async () => {
    const model = await buildModel({
      rootSecurity: '[{ BearerAuth: [] }]',
      operationSecurity: '[]',
      options: [],
    });

    expect(listSecurityShapes(model)).toEqual([]);
  });

  it('refuses an AND pair when only one half is bound, naming the missing half', async () => {
    const model = await buildModel({
      rootSecurity: '[{ KeyAuth: [], EmailAuth: [] }]',
      options: [keyOption],
    });

    const [shape] = listSecurityShapes(model);

    expect(shape?.description).toContain('EmailAuth');
  });

  it('builds an AND pair once both halves are bound', async () => {
    const model = await buildModel({
      rootSecurity: '[{ KeyAuth: [], EmailAuth: [] }]',
      options: [keyOption, emailOption],
    });

    expect(listSecurityShapes(model)).toEqual([]);
  });

  it('builds when one alternative of several is fully bound', async () => {
    const model = await buildModel({
      rootSecurity: '[{ KeyAuth: [], EmailAuth: [] }, { BearerAuth: [] }]',
      options: [tokenOption],
    });

    expect(listSecurityShapes(model)).toEqual([]);
  });

  it('refuses [{BearerAuth}, {Undefined}] when no option is bound: an undefined scheme is not no authentication', async () => {
    const model = await buildModel({
      rootSecurity: '[{ BearerAuth: [] }, { Undefined: [] }]',
      options: [],
    });

    const [shape] = listSecurityShapes(model);

    expect(shape?.description).toContain('Undefined');
  });

  it('raises Security/SchemeNotFound at the security list that names an undefined scheme', async () => {
    const { diagnostics } = await buildWithDiagnostics({
      operationSecurity: '[{ BearerAuth: [] }, { Undefined: [] }]',
      options: [tokenOption],
    });

    const found = diagnostics.filter(({ code }) => code === 'Security/SchemeNotFound');

    expect(found).toHaveLength(1);
    expect(found[0]?.severity).toBe(DiagnosticSeverity.error);
    expect(found[0]?.message).toContain('Undefined');
    expect(found[0]?.location.spec?.jsonPointer).toContain('/paths/~1pings/get/security');
  });

  it('raises Security/SchemeNotFound once for a root list that many operations inherit', async () => {
    const { diagnostics } = await buildWithDiagnostics({
      rootSecurity: '[{ Undefined: [] }]',
      options: [],
    });

    expect(diagnostics.filter(({ code }) => code === 'Security/SchemeNotFound')).toHaveLength(1);
  });

  it('builds [{BearerAuth}, {Undefined}] once BearerAuth is bound, apart from the SchemeNotFound error', async () => {
    const { model, diagnostics } = await buildWithDiagnostics({
      rootSecurity: '[{ BearerAuth: [] }, { Undefined: [] }]',
      options: [tokenOption],
    });

    expect(listSecurityShapes(model)).toEqual([]);
    expect(
      diagnostics
        .filter(({ severity }) => severity === DiagnosticSeverity.error)
        .map(({ code }) => code),
    ).toEqual(['Security/SchemeNotFound']);
  });

  it('refuses an operation only digest authenticates, though both digest options are bound', async () => {
    const model = await buildModel({
      rootSecurity: '[{ DigestAuth: [] }]',
      options: digestOptions,
    });

    const [shape, ...others] = listSecurityShapes(model);

    expect(others).toEqual([]);
    expect(shape?.owner).toBe('F11 (M2)');
    expect(shape?.description).toContain('pings.list (one of: DigestAuth)');
    expect(shape?.description).toContain(
      'Digest authentication is not written for TypeScript, so a client option bound to DigestAuth does not supply it',
    );
    expect(shape?.description).not.toContain('Schemes with no option');
  });

  it('refuses a digest scheme beside a bound bearer one, since the digest half cannot be sent', async () => {
    const model = await buildModel({
      rootSecurity: '[{ DigestAuth: [], BearerAuth: [] }]',
      options: [...digestOptions, tokenOption],
    });

    const [shape, ...others] = listSecurityShapes(model);

    expect(others).toEqual([]);
    expect(typeScriptWriter.findUnwritableShapes(model).map(({ kind }) => kind)).toEqual([
      UnwritableShapeKind.missingCredentialOption,
    ]);
    expect(shape?.description).toContain('pings.list (one of: DigestAuth + BearerAuth)');
    expect(shape?.description).toContain('does not supply it');
    expect(shape?.description).not.toContain('Schemes with no option');
  });

  it('names both what has no option and what digest cannot supply', async () => {
    const model = await buildModel({
      rootSecurity: '[{ DigestAuth: [], KeyAuth: [] }]',
      options: digestOptions,
    });

    const [shape] = listSecurityShapes(model);

    expect(shape?.description).toContain('Schemes with no option: KeyAuth.');
    expect(shape?.description).toContain('a client option bound to DigestAuth does not supply it');
  });

  it('builds an operation that offers digest or bearer once bearer is bound', async () => {
    const model = await buildModel({
      rootSecurity: '[{ DigestAuth: [] }, { BearerAuth: [] }]',
      options: [...digestOptions, tokenOption],
    });

    expect(listSecurityShapes(model)).toEqual([]);
  });

  it('does not refuse a spec that declares no security', async () => {
    const model = await buildModel({ options: [] });

    expect(listSecurityShapes(model)).toEqual([]);
  });
});
