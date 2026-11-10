import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel, ModelNamingService } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';

import type { TypeScriptWriter } from '../services/typescript.writer.js';
import { createTypescriptModule } from '../typescript.module.js';

const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);

/**
 * Builds the TypeScript target writer as the composition root wires it, for the specs of the
 * packages that must not import the target, such as `artefacts`. They reach the target's rules
 * through `typeScriptWriter.languageProfile`, as their production code does.
 *
 * @param namingService - the SDK model's naming service the writer cases names with; a fresh
 *   `ModelNamingService` unless a spec stubs it.
 * @returns the writer, whose `languageProfile` is its own.
 */
export function createTypeScriptWriter(
  namingService: ModelNamingService = new ModelNamingService(),
): TypeScriptWriter {
  return createTypescriptModule(namingService).typeScriptWriter;
}

/** The TypeScript target writer, wired as the composition root wires it. */
export const typeScriptWriter = createTypeScriptWriter(modelNamingService);

/**
 * Builds an SDK model through the real pipeline, shared by the specs that write and build whole
 * SDKs.
 *
 * @param parentDirectory - an existing directory, in which a fresh input directory is made.
 * @param specYaml - the spec.
 * @param configYaml - the config.
 * @returns the SDK model.
 * @throws Error when the spec or the config does not load.
 */
export async function buildModel(
  parentDirectory: string,
  specYaml: string,
  configYaml: string,
): Promise<ISdkModel> {
  const directory = mkdtempSync(join(parentDirectory, 'input-'));
  writeFileSync(join(directory, 'openapi.yml'), specYaml);
  writeFileSync(join(directory, 'stainless.yml'), configYaml);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(directory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(directory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the spec did not load');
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

/**
 * Writes files below a directory.
 *
 * @param directory - the directory.
 * @param files - the files, at paths relative to it.
 */
export function writeFiles(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    const target = join(directory, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
}
