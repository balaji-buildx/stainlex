import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ModelNamingService } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { skeletonFixtureDirectory } from './python-fixture.spec-support.js';
import { PyprojectFileService } from './pyproject-file.service.js';
import { PythonLayoutService } from './python-layout.service.js';
import { PythonNamingService } from './python-naming.service.js';
import { PythonScriptsService } from './python-scripts.service.js';
import { PythonVersionRangeService } from './python-version-range.service.js';

const pythonLayoutService = new PythonLayoutService(
  new PythonNamingService(new ModelNamingService()),
);
const pythonVersionRangeService = new PythonVersionRangeService();
const pyprojectFileService = new PyprojectFileService(
  pythonLayoutService,
  pythonVersionRangeService,
);
const pythonScriptsService = new PythonScriptsService(
  pythonLayoutService,
  pythonVersionRangeService,
);

/** The emitted text the gate reads: the bootstrap script and `pyproject.toml`. */
interface IEmittedPackageFiles {
  readonly bootstrap: string;
  readonly pyproject: string;
}

/**
 * Runs a Python target config through the real pipeline and the two writers, reading the emitted
 * text only: Rye is not seeded and nothing here touches the network.
 *
 * @param pythonConfig - the replacement for the skeleton fixture's `python:` target line.
 * @returns the text of `scripts/bootstrap` and `pyproject.toml`.
 */
async function emitPackageFiles(pythonConfig: string): Promise<IEmittedPackageFiles> {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-python-package-files-'));
  try {
    cpSync(skeletonFixtureDirectory, directory, { recursive: true });
    const configPath = join(directory, 'stainless.yml');
    writeFileSync(
      configPath,
      readFileSync(configPath, 'utf8').replace('python: { package_name: acme }', pythonConfig),
    );
    const model = await buildFixtureModel(directory, ['python']);
    const bootstrap = pythonScriptsService
      .buildScriptFiles(model)
      .find(({ path }) => path === 'scripts/bootstrap');
    if (bootstrap === undefined) {
      throw new Error('no scripts/bootstrap in the output');
    }
    return {
      bootstrap: bootstrap.content,
      pyproject: pyprojectFileService.buildPyproject(model).content,
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe('F22 acceptance 4: Rye or uv in the emitted scripts', () => {
  it('f22-acceptance-4: no edition and no use_uv gives the Rye form (`wiki/03-stainless-reference/targets/python.md` use_uv row: false before python.2025-11-20)', async () => {
    const { bootstrap, pyproject } = await emitPackageFiles('python: { package_name: acme }');

    expect(bootstrap).toContain('rye sync --all-features');
    expect(bootstrap).not.toContain('uv sync');
    expect(pyproject).toContain('[tool.rye]');
    expect(pyproject).not.toContain('[tool.uv]');
  });

  it('f22-acceptance-4: edition python.2025-11-20 gives the uv form (editions.md: the default package manager changes from Rye to uv)', async () => {
    const { bootstrap, pyproject } = await emitPackageFiles(
      'python: { package_name: acme, edition: python.2025-11-20 }',
    );

    expect(bootstrap).toContain('uv sync --all-extras');
    expect(bootstrap).not.toContain('rye sync');
    expect(pyproject).toContain('[tool.uv]');
    expect(pyproject).not.toContain('[tool.rye]');
  });

  it('f22-acceptance-4: use_uv true under python.2025-10-08 gives the uv form (the option opts in before the edition default)', async () => {
    const { bootstrap, pyproject } = await emitPackageFiles(
      'python: { package_name: acme, edition: python.2025-10-08, options: { use_uv: true } }',
    );

    expect(bootstrap).toContain('uv sync --all-extras');
    expect(bootstrap).not.toContain('rye sync');
    expect(pyproject).toContain('[tool.uv]');
    expect(pyproject).not.toContain('[tool.rye]');
  });
});
