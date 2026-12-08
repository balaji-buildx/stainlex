import { type ISdkModel } from '@stainlex/sdk-model';
import { type IOutputFile } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { skeletonFixtureDirectory } from './python-fixture.spec-support.js';
import { PythonVersionRangeService } from './python-version-range.service.js';
import { RepositoryToolingFileService } from './repository-tooling-file.service.js';

const repositoryToolingFileService = new RepositoryToolingFileService(
  new PythonVersionRangeService(),
);

/** Builds the tooling files of the skeleton fixture with the given Python target options. */
function buildFiles(
  model: ISdkModel,
  pythonTarget: Partial<NonNullable<ISdkModel['pythonTarget']>> = {},
): readonly IOutputFile[] {
  return repositoryToolingFileService.buildToolingFiles({
    ...model,
    pythonTarget: { target: 'python', packageName: 'acme', ...pythonTarget },
  });
}

/** Reads one file's content. */
function contentOf(files: readonly IOutputFile[], path: string): string | undefined {
  return files.find((file) => file.path === path)?.content;
}

describe('RepositoryToolingFileService', () => {
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
  });

  it('writes the Rye form: Brewfile for rye, .python-version 3.9.18 and the Pydantic v1 nox session', () => {
    const files = buildFiles(model);

    expect(files.map(({ path }) => path)).toEqual(['.python-version', 'Brewfile', 'noxfile.py']);
    expect(contentOf(files, 'Brewfile')).toBe('brew "rye"\n\n');
    expect(contentOf(files, '.python-version')).toBe('3.9.18\n');
    expect(contentOf(files, 'noxfile.py')).toBe(
      [
        'import nox',
        '',
        '',
        '@nox.session(reuse_venv=True, name="test-pydantic-v1")',
        'def test_pydantic_v1(session: nox.Session) -> None:',
        '    session.install("-r", "requirements-dev.lock")',
        '    session.install("pydantic<2")',
        '',
        '    session.run("pytest", "--showlocals", "--ignore=tests/functional", *session.posargs)',
        '',
      ].join('\n'),
    );
  });

  it('writes the uv form: Brewfile for uv and no noxfile', () => {
    const files = buildFiles(model, { useUv: true });

    expect(files.map(({ path }) => path)).toEqual(['.python-version', 'Brewfile']);
    expect(contentOf(files, 'Brewfile')).toBe('brew "uv"\n\n');
  });

  it('pins .python-version to the lowest supported minor', () => {
    expect(contentOf(buildFiles(model, { pythonVersionRange: '>=3.10' }), '.python-version')).toBe(
      '3.10.16\n',
    );
    expect(contentOf(buildFiles(model, { pythonVersionRange: '>=3.12' }), '.python-version')).toBe(
      '3.12\n',
    );
  });

  it('writes no lock file in either form', () => {
    for (const files of [buildFiles(model), buildFiles(model, { useUv: true })]) {
      expect(files.some(({ path }) => path.endsWith('.lock'))).toBe(false);
    }
  });
});
