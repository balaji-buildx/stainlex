import { ModelNamingService } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { ClientEnvironmentService } from './client-environment.service.js';
import { PackageFileService } from './package-file.service.js';
import { skeletonFixtureDirectory } from './python-fixture.spec-support.js';
import { PythonLayoutService } from './python-layout.service.js';
import { PythonNamingService } from './python-naming.service.js';

describe('PackageFileService', () => {
  it('marks the version line of _version.py for release-please (python-output-observed-v1, topic 1: I _version.py:3-4@12b6674)', async () => {
    const model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    const service = new PackageFileService(
      new PythonLayoutService(new PythonNamingService(new ModelNamingService())),
      new ClientEnvironmentService(),
    );

    const versionFile = service
      .buildPackageFiles(model)
      .find(({ path }) => path === 'src/acme/_version.py');

    expect(versionFile?.content).toBe(
      '__title__ = "acme"\n__version__ = "0.1.0-alpha.1"  # x-release-please-version\n',
    );
  });
});
