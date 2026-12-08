import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { buildClientCoreModel } from '../../test/fixture-model.js';
import { goModuleRequirements } from '../constants/go-module-requirements.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import { createGoModule } from '../go.module.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

describe('GoPackageFilesService (M5b task 466): go.mod, and no go.sum', () => {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  const { goWriter } = createGoModule(modelNamingService);

  it.each([GoSurface.v1, GoSurface.v2])(
    'writes go.mod as task 443 does, with its module, directive and requirements, and no go.sum (%s)',
    async (surface) => {
      const model = await buildClientCoreModel(repositoryRoot, surface);
      const files = await goWriter.write(model, { generatorVersion: '0.0.0-test' });
      const goMod = files.find(({ path }) => path === 'go.mod');
      const requires = [false, true]
        .map(
          (isIndirect) =>
            `require (\n${goModuleRequirements
              .filter((requirement) => requirement.isIndirect === isIndirect)
              .map(({ path, version }) => `\t${path} ${version}${isIndirect ? ' // indirect' : ''}`)
              .join('\n')}\n)\n`,
        )
        .join('\n');

      expect(goMod?.content).toBe(`module conformance.invalid/acme-go\n\ngo 1.22\n\n${requires}`);
      expect(files.map(({ path }) => path)).not.toContain('go.sum');
      expect(files.filter(({ path }) => /(^|\/)go\.(mod|sum)$/u.test(path))).toHaveLength(1);
    },
  );
});
