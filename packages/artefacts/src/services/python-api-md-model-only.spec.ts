import { SpecPointerService } from '@stainlex/openapi';
import type { ISdkModel } from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import { createTestPythonModule } from '../../../targets/python/src/test-support/readme-pipeline.spec-support.js';
import {
  isaacusSurface,
  oneBusAwaySurface,
} from '../../../targets/python/src/test-support/python-surface-fixtures.spec-support.js';
import {
  buildSurfaceModel,
  readPinnedFile,
} from '../../../targets/python/src/test-support/python-surface.spec-support.js';
import { createArtefactsModule } from '../artefacts.module.js';

describe("Python api.md: a models-only sub-resource's group, in resource order (task 481)", () => {
  const { pythonWriter } = createTestPythonModule();
  const { apiMdFileService } = createArtefactsModule(
    pythonWriter.languageProfile,
    new SpecPointerService(),
  );
  let isaacus: ISdkModel;

  beforeAll(async () => {
    isaacus = await buildSurfaceModel(isaacusSurface, false);
  }, 60_000);

  it('writes the ILGS group after Enrichments, its models by name (I api.md:65-88@12b6674)', () => {
    const pinned = readPinnedFile(isaacusSurface, '../../api.md').split('\n');
    const written = apiMdFileService.build(isaacus).content.split('\n');

    expect(pinned.slice(64, 72)).toEqual([
      '# ILGS',
      '',
      '## v1',
      '',
      'Types:',
      '',
      '```python',
      'from isaacus.types.ilgs.v1 import (',
    ]);
    expect(written.slice(64, 88)).toEqual(pinned.slice(64, 88));
  });

  it('writes the whole api.md of I @12b6674', () => {
    expect(apiMdFileService.build(isaacus).content).toBe(
      readPinnedFile(isaacusSurface, '../../api.md'),
    );
  });
});

describe('Python api.md: the `Shared Types` group (follow-up 481-S)', () => {
  const { pythonWriter } = createTestPythonModule();
  const { apiMdFileService } = createArtefactsModule(
    pythonWriter.languageProfile,
    new SpecPointerService(),
  );
  let oneBusAway: ISdkModel;

  beforeAll(async () => {
    oneBusAway = await buildSurfaceModel(oneBusAwaySurface, false);
  }, 60_000);

  it("opens api.md with O's `# Shared Types` fence, no `Types:` label (O api.md:1-5@b90fe1f)", () => {
    const pinned = readPinnedFile(oneBusAwaySurface, '../../api.md').split('\n');
    const written = apiMdFileService.build(oneBusAway).content.split('\n');

    expect(pinned.slice(0, 5)).toEqual([
      '# Shared Types',
      '',
      '```python',
      'from onebusaway.types import References, ResponseWrapper',
      '```',
    ]);
    expect(written.slice(0, 5)).toEqual(pinned.slice(0, 5));
  });
});
