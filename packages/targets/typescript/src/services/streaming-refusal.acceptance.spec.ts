import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { UnwritableShapeKind } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { requireShape } from './unwritable-shape.spec-support.js';

const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-streaming-refusal-'));

/** A spec with one dual-mode endpoint: a JSON response, and an event stream when asked. */
const specYaml = [
  'openapi: 3.1.0',
  'info: { title: Messages API, version: 1.0.0 }',
  'paths:',
  '  /messages:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema: { type: object, properties: { model: { type: string }, stream: { type: boolean } } }',
  '      responses:',
  "        '200':",
  '          description: OK',
  '          content:',
  '            application/json: { schema: { type: object, properties: { id: { type: string } } } }',
  '            text/event-stream: { schema: { type: string } }',
].join('\n');

/**
 * Builds the SDK model of a config whose `messages` resource has the given `create` method.
 *
 * @param createLine - the method's line under `resources.messages.methods`.
 * @returns the SDK model.
 */
async function buildModel(createLine: string): Promise<ISdkModel> {
  const directory = mkdtempSync(join(temporaryDirectory, 'build-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(specPath, specYaml);
  writeFileSync(
    configPath,
    [
      'organization: { name: acme }',
      'environments: { production: https://api.acme.example }',
      'targets:',
      '  typescript: { package_name: acme }',
      'resources:',
      '  messages:',
      '    methods:',
      createLine,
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
    throw new Error('the messages spec did not load');
  }
  return sdkModelBuilderService.build(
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
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

describe('a streaming method in TypeScript before its writer (F14, P1 writer rule)', () => {
  it('a dual-mode streaming method with a JSON response is refused as Unsupported/NotYetWritten, owned by F14', async () => {
    const model = await buildModel(
      '      create: { endpoint: post /messages, streaming: { param_discriminator: stream, params_type_name: MessageCreateParams } }',
    );

    expect(
      requireShape(
        typeScriptWriter.findUnwritableShapes(model),
        UnwritableShapeKind.streamingMethod,
      ),
    ).toEqual({
      kind: UnwritableShapeKind.streamingMethod,
      specPointer: '/paths/~1messages/post',
      configKeyPath: null,
      owner: 'F14 (M2)',
      description:
        'method messages.create: the TypeScript streaming method (sse) is not written yet',
    });
  });

  it('a method whose streaming skips TypeScript is not refused for streaming', async () => {
    const model = await buildModel(
      '      create: { endpoint: post /messages, streaming: { param_discriminator: stream, params_type_name: MessageCreateParams, skip: [node] } }',
    );

    expect(
      typeScriptWriter
        .findUnwritableShapes(model)
        .filter(({ kind }) => kind === UnwritableShapeKind.streamingMethod),
    ).toEqual([]);
  });

  it('the same method without a streaming block is not refused', async () => {
    const model = await buildModel('      create: post /messages');

    expect(typeScriptWriter.findUnwritableShapes(model)).toEqual([]);
  });
});
