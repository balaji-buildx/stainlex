import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { createSdkModelModule } from '../sdk-model.module.js';

const specPath = fileURLToPath(
  new URL('../../../../test/fixtures/openapi/transforms.yaml', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-transform-acceptance-'));

interface IBuildOutcome {
  model: ISdkModel;
  descriptions: ReadonlyArray<string | undefined>;
  diagnostics: readonly IDiagnostic[];
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Builds the SDK model of the transforms fixture under a config with the given transforms.
 *
 * @param transformLines - the entries under `openapi.transforms:`, already indented.
 * @returns the model, the operation descriptions after the transforms and every diagnostic.
 */
async function buildWithTransforms(transformLines: string): Promise<IBuildOutcome> {
  const configPath = join(temporaryDirectory, 'stainless.yml');
  writeFileSync(
    configPath,
    [
      'organization: { name: acme }',
      'environments: {}',
      'readme: {}',
      'resources:',
      '  accounts:',
      '    models: { account: Account }',
      '    methods: { list: get /accounts }',
      'openapi:',
      '  transforms:',
      transformLines,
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
      transforms: config?.openapi?.transforms ?? [],
      configPositions: configDocument.positions,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error(`the inputs did not load: ${JSON.stringify(collector.list())}`);
  }
  const model = sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: [], generatedTargets: [] },
      reservedTypeNames: [],
    },
    collector,
  );
  const paths = spec.document.paths ?? {};
  const descriptions = Object.values(paths).map((pathItem) => pathItem.get?.description);
  return { model, descriptions, diagnostics: collector.list() };
}

describe('F5 acceptance', () => {
  it('f5-acceptance-1: remove $.components.schemas.Account.properties.internal drops it from the Account model', async () => {
    const { model, diagnostics } = await buildWithTransforms(
      [
        '    - command: remove',
        '      reason: hide internal',
        '      args: { target: "$.components.schemas.Account.properties.internal" }',
      ].join('\n'),
    );
    const account = model.models.find(({ name }) => name === 'Account');

    expect(account?.properties.map(({ wireName }) => wireName)).toEqual(['id', 'name']);
    expect(diagnostics.filter(({ code }) => code.startsWith('Transform/'))).toEqual([]);
  });

  it('f5-acceptance-2: update with template true and value "Acme {{value}}" rewrites every matched description', async () => {
    const { descriptions } = await buildWithTransforms(
      [
        '    - command: update',
        '      args:',
        '        target: "$.paths.*.get.description"',
        '        value: "Acme {{value}}"',
        '        template: true',
      ].join('\n'),
    );

    expect(descriptions).toEqual(['Acme Lists the accounts.', 'Acme Gets a user.']);
  });

  it("f5-acceptance-3: append adding an existing property is Transform/Failed at the entry's line suggesting merge", async () => {
    const { diagnostics } = await buildWithTransforms(
      [
        '    - command: append',
        '      reason: add the name',
        '      args:',
        '        target: "$.components.schemas.Account.properties"',
        '        value: { name: { type: string } }',
      ].join('\n'),
    );
    const failures = diagnostics.filter(({ code }) => code === 'Transform/Failed');

    const [failure] = failures;

    expect(failures).toHaveLength(1);
    expect(failure?.severity).toBe(DiagnosticSeverity.error);
    expect(failure?.location.spec).toBeNull();
    expect(failure?.location.config?.line).toBe(10);
    expect(failure?.location.config?.keyPath).toBe('openapi.transforms[0]');
    expect(failure?.fix).toContain('merge');
    expect(failures[0]?.message).toContain('add the name');
  });

  it('f5-acceptance-4: a remove whose target no longer exists is Transform/Useless, not an error', async () => {
    const { diagnostics } = await buildWithTransforms(
      [
        '    - command: remove',
        '      reason: hide legacy',
        '      args: { target: "$.components.schemas.Account.properties.legacy" }',
      ].join('\n'),
    );
    const transformFindings = diagnostics.filter(({ code }) => code.startsWith('Transform/'));

    expect(transformFindings).toEqual([
      expect.objectContaining({ code: 'Transform/Useless', severity: DiagnosticSeverity.note }),
    ]);
  });

  it('a diagnostic on a transform-written endpoint carries the config entry beside the spec', async () => {
    const { diagnostics } = await buildWithTransforms(
      [
        '    - command: append',
        '      args:',
        '        target: "$.paths[\\"/users/{id}\\"]"',
        "        value: { delete: { responses: { '204': { description: Deleted. } } } }",
      ].join('\n'),
    );
    const [notConfigured] = diagnostics.filter(
      ({ code, message }) =>
        code === 'Endpoint/NotConfigured' && message.startsWith('delete /users/{id}'),
    );

    expect(notConfigured?.location.config).toEqual(
      expect.objectContaining({ keyPath: 'openapi.transforms[0]' }),
    );
  });

  it('a dangling $ref a transform wrote is reported at the config entry and the nearest spec node', async () => {
    const { diagnostics } = await buildWithTransforms(
      [
        '    - command: update',
        '      args:',
        '        target: "$.components.schemas.Account.properties.name"',
        "        value: { $ref: '#/components/schemas/Missing' }",
      ].join('\n'),
    );
    const [notFound] = diagnostics.filter(({ code }) => code === 'OAS/ReferenceNotFound');

    expect(notFound?.location.config?.keyPath).toBe('openapi.transforms[0]');
    // The written $ref is in no spec file, so the spec half names the nearest node that is.
    expect(notFound?.location.spec?.jsonPointer).toBe('/components/schemas/Account/properties');
  });
});
