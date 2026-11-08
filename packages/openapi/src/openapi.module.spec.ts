import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { createOpenapiModule } from './openapi.module.js';
import { NodeRemoteDocumentFetcher } from './services/node.remote-document-fetcher.js';

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-openapi-module-'));
const specPath = fileURLToPath(
  new URL('../../../test/fixtures/openapi/transforms.yaml', import.meta.url),
);

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

describe('createOpenapiModule', () => {
  it("the transform stage uses the module's TransformTargetService", async () => {
    const { yamlSourceService } = createSourcePositionsModule();
    const configModule = createConfigModule(yamlSourceService);
    const { specLoaderService, transformTargetService } = createOpenapiModule(
      yamlSourceService,
      new NodeRemoteDocumentFetcher(null),
    );
    const resolvePointers = vi.spyOn(transformTargetService, 'resolvePointers');
    const configPath = join(temporaryDirectory, 'stainless.yml');
    writeFileSync(
      configPath,
      [
        'organization: { name: acme }',
        'openapi:',
        '  transforms:',
        '    - command: remove',
        '      args: { target: "$.components.schemas.Account.properties.internal" }',
      ].join('\n'),
    );
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const configDocument = configModule.configLoaderService.load(configPath, collector);
    const config = configModule.configValidationService.validate(configDocument, collector);

    await specLoaderService.load(
      {
        specPaths: [specPath],
        allowRemoteRefs: false,
        readPaths: [],
        transforms: config?.openapi?.transforms ?? [],
        configPositions: configDocument.positions,
      },
      collector,
    );

    expect(resolvePointers).toHaveBeenCalled();
  });
});
