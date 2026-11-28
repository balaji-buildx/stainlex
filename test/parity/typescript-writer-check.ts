import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import type { IParityWriterCheck } from '@stainlex/migrate';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IScratchFile } from '@stainlex/surface';
import { createTypescriptModule } from '@stainlex/target-typescript';
import { TargetCheckStep } from '@stainlex/writer-kit';

/** The target the writer check is the type-check of. */
const typescriptTarget = 'typescript';

const nodeRequire = createRequire(import.meta.url);

const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);

/**
 * Finds a package in stainlex's own installation, as the build's check runner does
 * (`CheckCommandRunnerService.resolveInstalledPath`, ruling G42): the first `node_modules` above this
 * file that holds it.
 *
 * @param packageName - the package, for example `@types/jest`.
 * @returns its directory.
 * @throws Error when it is not installed.
 */
function resolveInstalledPackage(packageName: string): string {
  const found = (nodeRequire.resolve.paths(packageName) ?? [])
    .map((directory) => join(directory, packageName))
    .find((candidate) => existsSync(candidate));
  if (found === undefined) {
    throw new Error(`${packageName} is not installed with stainlex.`);
  }
  return found;
}

/**
 * Builds the SDK model of a config and a spec through the model pipeline's own services: the config
 * loaded and validated, its editions resolved, the spec loaded, then the model built for the
 * TypeScript target with its writer's reserved names.
 *
 * @param configPath - the config.
 * @param specPath - the spec.
 * @returns the model.
 * @throws Error when either does not load.
 * @remarks
 * No spec transform is applied: neither config this proof builds (the anthropic derivation and
 * kernel/hypeman) declares one. Only the package name and the dependency fields are read from the
 * model, by `buildCheckConfigFiles`.
 */
async function buildModel(configPath: string, specPath: string): Promise<ISdkModel> {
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
    throw new Error(`${configPath} or ${specPath} did not load.`);
  }
  return sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: {
        enabledTargets: [typescriptTarget],
        generatedTargets: [typescriptTarget],
      },
      reservedTypeNames: typeScriptWriter.reservedTypeNames,
    },
    collector,
  );
}

/**
 * Builds the TypeScript writer check the parity runner's check 1 compiles a baseline's tests with:
 * the writer's lint step and its check-only configs for the SDK model of the new SDK's inputs, as
 * `diff`'s baseline compile check gets them (M6, `createConfigBuilder` in `diff.wiring.ts`).
 *
 * @param configPath - the config the new SDK was built from.
 * @param specPath - the spec it was built from.
 * @returns the writer check.
 */
export async function createTypescriptWriterCheck(
  configPath: string,
  specPath: string,
): Promise<IParityWriterCheck> {
  const model = await buildModel(configPath, specPath);
  return {
    checkCommands: typeScriptWriter.checkCommands.filter(
      ({ step }) => step === TargetCheckStep.lint,
    ),
    buildConfigFiles: (sdkPath, configDirectory): readonly IScratchFile[] =>
      typeScriptWriter
        .buildCheckConfigFiles(model, {
          sdkPath,
          configDirectory,
          resolvePackageDirectory: resolveInstalledPackage,
        })
        .map(({ path, content }) => ({ path, bytes: Buffer.from(content, 'utf8') })),
  };
}
