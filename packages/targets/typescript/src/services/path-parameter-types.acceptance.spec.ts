import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { UnwritableShapeKind } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { compileStrictly } from './typescript-compile.spec-support.js';

const fixtureRoot = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-path-types-'));

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Builds the SDK model of a fixture of the `sdk-model` fixtures.
 *
 * @param directory - the fixture's directory under `sdk-model`.
 * @returns the SDK model.
 */
async function buildModel(directory: string): Promise<ISdkModel> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureRoot, directory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureRoot, directory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error(`the ${directory} fixture did not load`);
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

describe('path parameters that are nullable or have no type (F10)', () => {
  it('writes a nullable enum path parameter without null, and an untyped one as its text, and compiles', async () => {
    const model = await buildModel('path-parameter-types');
    const files = await typeScriptWriter.write(model, { generatorVersion: '0.0.0-test' });
    const resource = files.find((file) => file.path === 'src/resources/things.ts')?.content;

    expect(resource).toContain("retrieve(kind: 'alpha' | 'beta',");
    expect(resource).toContain("kind: 'alpha' | 'beta';");
    expect(resource).toContain('byMode(mode: Mode,');
    expect(resource).toContain('encodeURIComponent(mode)');
    expect(resource).toContain('encodeURIComponent(count)');
    expect(resource).toContain('encodeURIComponent(String(ref))');
    expect(resource).not.toContain('| null');
    expect(compileStrictly(files, temporaryDirectory, 'pathtypes')).toEqual({
      status: 0,
      output: '',
    });
  });
});

describe('path parameters that are an array or an object (F19)', () => {
  it('refuses each, as pathParameterType owned by F19, so it never reaches encodeURIComponent', async () => {
    const model = await buildModel('refused-path-parameter-types');

    expect(typeScriptWriter.findUnwritableShapes(model)).toEqual([
      {
        kind: UnwritableShapeKind.pathParameterType,
        specPointer: '/paths/~1things~1{ids}/get/parameters/0',
        configKeyPath: null,
        owner: 'F19 (M2)',
        description:
          'method things.by_ids: path parameter ids is a list, which no URL segment carries without a serialisation Stainless does not document',
      },
      {
        kind: UnwritableShapeKind.pathParameterType,
        specPointer: '/paths/~1filters~1{filter}/get/parameters/0',
        configKeyPath: null,
        owner: 'F19 (M2)',
        description:
          'method things.by_filter: path parameter filter is an object, which no URL segment carries without a serialisation Stainless does not document',
      },
      {
        kind: UnwritableShapeKind.pathParameterType,
        specPointer: '/paths/~1records~1{record}/get/parameters/0',
        configKeyPath: null,
        owner: 'F19 (M2)',
        description:
          'method things.by_record: path parameter record is an object, which no URL segment carries without a serialisation Stainless does not document',
      },
      {
        kind: UnwritableShapeKind.pathParameterType,
        specPointer: '/paths/~1record-lists~1{records}/get/parameters/0',
        configKeyPath: null,
        owner: 'F19 (M2)',
        description:
          'method things.by_records: path parameter records is a list, which no URL segment carries without a serialisation Stainless does not document',
      },
      {
        kind: UnwritableShapeKind.pathParameterType,
        specPointer: '/paths/~1eithers~1{either}/get/parameters/0',
        configKeyPath: null,
        owner: 'F19 (M2)',
        description:
          'method things.by_either: path parameter either is an object, which no URL segment carries without a serialisation Stainless does not document',
      },
      {
        kind: UnwritableShapeKind.pathParameterType,
        specPointer: '/paths/~1choices~1{choice}/get/parameters/0',
        configKeyPath: null,
        owner: 'F19 (M2)',
        description:
          'method things.by_choice: path parameter choice is an object, which no URL segment carries without a serialisation Stainless does not document',
      },
    ]);
  });
});
