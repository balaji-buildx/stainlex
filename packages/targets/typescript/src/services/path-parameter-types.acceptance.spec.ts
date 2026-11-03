import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { compileStrictly } from './typescript-compile.spec-support.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/path-parameter-types/', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
const { typeScriptWriter } = createTypescriptModule();
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-path-types-'));

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Builds the path-parameter-types fixture and writes its TypeScript SDK.
 *
 * @returns the written files; none when the writer refuses a shape.
 */
async function buildFixture(): Promise<readonly IOutputFile[]> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureDirectory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the path-parameter-types fixture did not load');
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
  const shapes = typeScriptWriter.findUnwritableShapes(model);
  if (shapes.length > 0) {
    return [];
  }
  return typeScriptWriter.write(model, { generatorVersion: '0.0.0-test' });
}

describe('path parameters that are nullable or have no type (F10)', () => {
  it('writes a nullable enum path parameter without null, and an untyped one as its text, and compiles', async () => {
    const files = await buildFixture();
    const resource = files.find((file) => file.path === 'src/resources/things.ts')?.content;

    expect(resource).toContain("retrieve(kind: 'alpha' | 'beta',");
    expect(resource).toContain("kind: 'alpha' | 'beta';");
    expect(resource).toContain('encodeURIComponent(String(ref))');
    expect(resource).not.toContain('| null');
    expect(compileStrictly(files, temporaryDirectory, 'pathtypes')).toEqual({
      status: 0,
      output: '',
    });
  });
});
