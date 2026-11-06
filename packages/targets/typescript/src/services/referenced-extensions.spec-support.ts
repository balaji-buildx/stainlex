import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type IPropertyModel, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';

import { createTypescriptModule } from '../typescript.module.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/referenced-extensions/', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);

/** One build of the referenced-extensions fixture: the SDK model, the files written and every finding. */
export interface IReferencedExtensionsBuild {
  model: ISdkModel;
  files: readonly IOutputFile[];
  diagnostics: readonly IDiagnostic[];
}

/**
 * Builds the referenced-extensions fixture (skip and deprecation on `$ref`'d components, `allOf`
 * entries and parameter schemas, M2a task 9) through the real pipeline and writes its TypeScript SDK.
 *
 * @returns the SDK model, the files written and every finding.
 */
export async function buildReferencedExtensions(): Promise<IReferencedExtensionsBuild> {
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
    throw new Error('the referenced-extensions fixture did not load');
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
  return {
    model,
    files: await typeScriptWriter.write(model, { generatorVersion: '0.0.0-test' }),
    diagnostics: collector.list(),
  };
}

/**
 * Finds one property of the fixture's `Widget` model.
 *
 * @param model - the SDK model.
 * @param wireName - the property's name.
 * @returns the property, or `undefined` when the model has none of that name.
 */
export function findWidgetProperty(model: ISdkModel, wireName: string): IPropertyModel | undefined {
  return model.models
    .find(({ name }) => name === 'Widget')
    ?.properties.find((property) => property.wireName === wireName);
}
