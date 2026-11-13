import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { ToolchainKind } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { createGoModule } from '../go.module.js';

const clientCoreDirectory = fileURLToPath(
  new URL('../../../../conformance/fixtures/client-core/', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);

/**
 * Builds client-core's SDK model.
 *
 * @returns the model.
 */
async function buildClientCoreModel(): Promise<ISdkModel> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(clientCoreDirectory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(clientCoreDirectory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('client-core did not load');
  }
  return sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: ['go'], generatedTargets: ['go'] },
      reservedTypeNames: [],
    },
    collector,
  );
}

describe('GoConformanceDriver (M4 task 326, ON-11)', () => {
  const { goConformanceDriver } = createGoModule(modelNamingService);
  const driverBinary = process.platform === 'win32' ? 'driver.exe' : 'driver';
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildClientCoreModel();
  });

  it('compiles once with go into build/, and runs the built binary directly', () => {
    expect(goConformanceDriver.prepareCommands()).toEqual([
      {
        command: 'go',
        toolchain: ToolchainKind.go,
        args: ['-C', 'conformance', 'build', '-mod=mod', '-o', `../build/${driverBinary}`, '.'],
      },
    ]);
    expect(goConformanceDriver.sdkDirectoryName).toBe('sdk-go');
    expect(goConformanceDriver.runVariants).toEqual(['default']);
    expect(goConformanceDriver.buildVariants).toEqual([{ name: 'default', targetOptions: {} }]);
    expect(goConformanceDriver.runCommand(join('/fixtures', 'client-core'))).toEqual({
      command: join('/fixtures', 'client-core', 'build', driverBinary),
      toolchain: ToolchainKind.builtBinary,
      args: [],
    });
  });

  it('writes a driver module that replaces the SDK with the fixture sdk-go/', () => {
    const goMod = goConformanceDriver
      .files(model)
      .find(({ path }) => path === 'conformance/go.mod');

    expect(goMod?.content).toBe(
      'module stainlex.invalid/conformance\n\ngo 1.22\n\nrequire conformance.invalid/acme-go v0.0.0\n\nreplace conformance.invalid/acme-go => ../sdk-go\n',
    );
  });

  it('dispatches each written method by its neutral name and each option by its config name', () => {
    const main = goConformanceDriver
      .files(model)
      .find(({ path }) => path === 'conformance/main.go');

    expect(main?.content).toContain('\tcase "cards.retrieve":\n');
    expect(main?.content).toContain('return modelResult(client.Cards.Retrieve(ctx, arg0))');
    expect(main?.content).toContain('return listResult(client.Cards.List(ctx))');
    expect(main?.content).toContain(
      'if body.Name, err = requireArg[string](call.Args, "name"); err != nil {',
    );
    expect(main?.content).toContain('\t\treturn option.WithAPIKey(text), nil\n');
    expect(main?.content).toContain('sdk "conformance.invalid/acme-go"');
    expect(main?.content).not.toContain('stainlex:slot');
  });

  it('writes the same files twice (P3)', () => {
    expect(goConformanceDriver.files(model)).toEqual(goConformanceDriver.files(model));
  });
});
