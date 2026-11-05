import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { buildRequestContext, findMethod, testValueService } from './test-value.spec-support.js';

const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);

/**
 * Builds the SDK model of a spec and a config written inline, through the real pipeline.
 *
 * @param specYaml - the whole spec.
 * @param configYaml - the whole config.
 * @returns the SDK model.
 */
export async function buildInlineModel(specYaml: string, configYaml: string): Promise<ISdkModel> {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-test-values-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(specPath, specYaml);
  writeFileSync(configPath, configYaml);
  try {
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
      throw new Error('the inline spec or config did not load');
    }
    return sdkModelBuilderService.build(
      {
        spec,
        configDocument,
        config,
        editions: configModule.editionService.resolve(config, collector, configDocument.positions),
        extensionScanTargets: { enabledTargets: ['typescript'], generatedTargets: ['typescript'] },
        reservedTypeNames: [],
      },
      collector,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** A body whose `thing` is a declared model with read-only fields, one of them required. */
const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Things API, version: 1.0.0 }',
  'paths:',
  '  /things:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [thing]',
  "              properties: { thing: { $ref: '#/components/schemas/Thing' } }",
  "      responses: { '204': { description: Done. } }",
  'components:',
  '  schemas:',
  '    Thing:',
  '      type: object',
  '      additionalProperties: false',
  '      required: [version, name]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  "        version: { $ref: '#/components/schemas/Version' }",
  '        name: { type: string }',
  '    Version: { type: string, readOnly: true }',
].join('\n');

const configYaml = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
  '  things:',
  '    models: { thing: Thing }',
  '    methods:',
  '      create: post /things',
  '',
].join('\n');

describe('readOnly properties in request values (T3)', () => {
  it('leaves an optional readOnly property of a declared model out, and keeps one its type requires', async () => {
    const model = await buildInlineModel(specYaml, configYaml);
    const thing = findMethod(model, 'create').parameters.find(({ name }) => name === 'thing');
    if (thing === undefined) {
      throw new Error('the thing parameter was not built');
    }

    expect(
      testValueService.renderValue(thing.type, 'thing', buildRequestContext(model, true)),
    ).toBe("{ version: 'version', name: 'name' }");
  });
});
