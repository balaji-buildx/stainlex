import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ArtefactPackService } from '../../apps/action/src/services/artefact-pack.service.js';
import { PreviewArtefactKind } from '../../apps/action/src/enums/preview-artefact-kind.enum.js';
import type { IArtefactPackOutcome } from '../../apps/action/src/interfaces/i-artefact-pack-outcome.js';
import {
  ChildProcessService,
  childProcessKillGraceMs,
  EnvService,
  ToolchainService,
} from '../../packages/core/src/index.js';
import {
  GeneratedBranchService,
  GitBranchService,
  GitRepositoryService,
} from '../../packages/repo/src/index.js';
import {
  requirePythonWheelhouse,
  resolvePythonEnvironment,
} from '../../tools/seed-python-wheelhouse.mjs';
import { repositoryRoot, resolveSuiteScratchRoot, testTimeoutMs } from './e2e-support.js';

/**
 * M6 task 587, the preview's Python artefact: a package with the generated pyproject's build system
 * is packed by `uv build` into a wheel and an sdist, offline, its build backend (`hatchling==1.26.3`)
 * installed from the seeded wheelhouse alone. In the `python-go` shard, the one that restores the wheelhouse and the seeded
 * interpreters; a machine without them fails here, naming `pnpm seed:python`.
 */

const scratchRoot = resolveSuiteScratchRoot('m6-action-preview-python-pack');

describe('the preview packs a Python package offline from the seeded wheelhouse (M6 task 587)', () => {
  let outcome: IArtefactPackOutcome;

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    requirePythonWheelhouse(repositoryRoot);
    // `build` writes no Python SDK yet (the target is not shipped to `build`), so the package is the
    // generated pyproject's shape: the hatchling build backend the Python target pins.
    const sdk = join(scratchRoot, 'sdk/python');
    mkdirSync(join(sdk, 'src/acme'), { recursive: true });
    writeFileSync(
      join(sdk, 'pyproject.toml'),
      '[project]\nname = "acme"\nversion = "0.1.0"\n\n[build-system]\nrequires = ["hatchling==1.26.3"]\nbuild-backend = "hatchling.build"\n',
    );
    writeFileSync(join(sdk, 'src/acme/__init__.py'), '');
    const offlineEnvironment = {
      ...resolvePythonEnvironment(repositoryRoot),
      UV_OFFLINE: '1',
      UV_NO_INDEX: '1',
      UV_FIND_LINKS: join(repositoryRoot, '.cache/wheelhouse'),
      UV_PYTHON_DOWNLOADS: 'never',
    };
    for (const [name, value] of Object.entries(offlineEnvironment)) {
      vi.stubEnv(name, value);
    }
    const envService = new EnvService();
    const runner = new ChildProcessService(envService, childProcessKillGraceMs);
    outcome = await new ArtefactPackService({
      childProcessService: runner,
      toolchain: new ToolchainService(envService),
      gitBranchService: new GitBranchService(runner, 'git'),
      gitRepositoryService: new GitRepositoryService(runner, 'git'),
      generatedBranchService: new GeneratedBranchService(runner, 'git'),
    }).pack({
      target: 'python',
      outputDirectory: sdk,
      previewDirectory: join(scratchRoot, 'preview'),
      headRef: 'add-note',
      repositoryPath: null,
      commitMessage: 'feat(api): api update',
    });
  }, testTimeoutMs);

  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it('writes a wheel and an sdist, listed sorted and relative to the preview directory', () => {
    expect(outcome.diagnostics).toEqual([]);
    expect(outcome.artefact).toEqual({
      kind: PreviewArtefactKind.pythonDistribution,
      files: [
        'artefacts/python/acme-0.1.0-py2.py3-none-any.whl',
        'artefacts/python/acme-0.1.0.tar.gz',
      ],
      branch: null,
      commit: null,
    });
  });
});
