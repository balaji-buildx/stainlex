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
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-web-socket-refusal-'));

/** A spec with one HTTP endpoint and the two event unions of a realtime socket. */
const specYaml = [
  'openapi: 3.1.0',
  'info: { title: Realtime API, version: 1.0.0 }',
  'paths:',
  '  /health:',
  '    get:',
  "      responses: { '200': { description: OK } }",
  'components:',
  '  schemas:',
  '    ClientEvent:',
  '      oneOf: [{ $ref: "#/components/schemas/Ping" }, { $ref: "#/components/schemas/Pong" }]',
  '      discriminator: { propertyName: type }',
  '    Ping:',
  '      type: object',
  '      properties: { type: { const: ping } }',
  '    Pong:',
  '      type: object',
  '      properties: { type: { const: pong } }',
].join('\n');

/**
 * Builds the SDK model of a config whose `realtime` resource has the given websocket method.
 *
 * @param webSocketLine - the method's line under `resources.realtime.methods`.
 * @returns the SDK model.
 */
async function buildModel(webSocketLine: string): Promise<ISdkModel> {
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
      '  $client:',
      '    methods:',
      '      health: get /health',
      '  realtime:',
      '    methods:',
      webSocketLine,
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
    throw new Error('the realtime spec did not load');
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

describe('a websocket method in TypeScript before its writer (F14, P1 writer rule)', () => {
  it('a websocket method is refused as Unsupported/NotYetWritten, owned by F14', async () => {
    const model = await buildModel(
      '      connect: { type: websocket, path: /realtime, client_event_schema_uri: ClientEvent, server_event_schema_uri: ClientEvent }',
    );

    expect(
      requireShape(
        typeScriptWriter.findUnwritableShapes(model),
        UnwritableShapeKind.webSocketMethod,
      ),
    ).toEqual({
      kind: UnwritableShapeKind.webSocketMethod,
      specPointer: null,
      configKeyPath: 'resources.realtime.methods.connect',
      owner: 'F14 (M2)',
      description:
        'websocket method realtime.connect: the TypeScript WebSocket classes are not written yet',
    });
  });

  it('a websocket method skipped for TypeScript is not refused', async () => {
    const model = await buildModel(
      '      connect: { type: websocket, path: /realtime, client_event_schema_uri: ClientEvent, server_event_schema_uri: ClientEvent, skip: [typescript] }',
    );

    expect(typeScriptWriter.findUnwritableShapes(model)).toEqual([]);
  });
});
