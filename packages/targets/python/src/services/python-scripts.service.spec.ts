import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ArrayFormat, ModelNamingService, NestedFormat, type ISdkModel } from '@stainlex/sdk-model';
import { type IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { skeletonFixtureDirectory } from './python-fixture.spec-support.js';
import { PythonLayoutService } from './python-layout.service.js';
import { PythonNamingService } from './python-naming.service.js';
import { PythonScriptsService } from './python-scripts.service.js';
import { PythonVersionRangeService } from './python-version-range.service.js';
import { RuffFormatter } from './ruff.formatter.js';

const hostedStainlessChecker = fileURLToPath(
  new URL('../../../../../tools/check-no-hosted-stainless.mjs', import.meta.url),
);

const pythonScriptsService = new PythonScriptsService(
  new PythonLayoutService(new PythonNamingService(new ModelNamingService())),
  new PythonVersionRangeService(),
);

/** Builds the scripts and CI file of the model, with the Python target options and header given. */
function buildFiles(
  model: ISdkModel,
  pythonTarget: Partial<NonNullable<ISdkModel['pythonTarget']>> = {},
  fileHeader: string | null = null,
): readonly IOutputFile[] {
  return pythonScriptsService.buildScriptFiles({
    ...model,
    client: { ...model.client, fileHeader },
    pythonTarget: { target: 'python', packageName: 'acme', ...pythonTarget },
  });
}

/** Reads one file's content, failing when it is absent. */
function requireContent(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`no ${path} in the output`);
  }
  return file.content;
}

describe('PythonScriptsService', () => {
  let model: ISdkModel;
  let temporaryRoot: string;

  beforeAll(async () => {
    model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-python-scripts-'));
  });

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  it('writes the CI file and the five scripts with the docs formatter, in path order', () => {
    for (const files of [buildFiles(model), buildFiles(model, { useUv: true })]) {
      expect(files.map(({ path }) => path)).toEqual([
        '.github/workflows/ci.yml',
        'scripts/bootstrap',
        'scripts/format',
        'scripts/lint',
        'scripts/mock',
        'scripts/test',
        'scripts/utils/ruffen-docs.py',
      ]);
    }
  });

  it('writes the Rye form: rye sync, rye run, and pytest then the nox Pydantic v1 session', () => {
    const files = buildFiles(model);

    expect(requireContent(files, 'scripts/bootstrap')).toContain(
      'rye config --set-bool behavior.use-uv=true\n\nrye sync --all-features\n',
    );
    expect(requireContent(files, 'scripts/format')).toContain('rye run format\n');
    expect(requireContent(files, 'scripts/lint')).toContain("rye run python -c 'import acme'\n");
    const testScript = requireContent(files, 'scripts/test');
    expect(testScript).toContain('rye run pytest "$@"\n');
    expect(testScript).toContain('rye run nox -s test-pydantic-v1 -- "$@"\n');
  });

  it('writes the uv form: uv sync, a lock export, and ruff then the docs formatter', () => {
    const files = buildFiles(model, { useUv: true });

    const bootstrap = requireContent(files, 'scripts/bootstrap');
    expect(bootstrap).toContain('uv sync --all-extras\n');
    expect(bootstrap).toContain('uv export -o requirements-dev.lock --no-hashes\n');
    expect(requireContent(files, 'scripts/format')).toContain(
      'uv run python scripts/utils/ruffen-docs.py README.md $(find . -type f -name api.md)\n',
    );
    expect(requireContent(files, 'scripts/lint')).toContain("uv run python -c 'import acme'\n");
  });

  it('runs Steady @stdy/cli@0.22.1 in the mock, with the query settings as validator flags', () => {
    const mock = requireContent(buildFiles(model), 'scripts/mock');

    expect(mock).toContain('npm exec --package=@stdy/cli@0.22.1 -- steady');
    expect(mock).not.toContain('prism');
    expect(mock).toContain(
      '--validator-query-array-format=comma --validator-form-array-format=comma --validator-query-object-format=brackets --validator-form-object-format=brackets',
    );

    const repeated = requireContent(
      pythonScriptsService.buildScriptFiles({
        ...model,
        querySettings: {
          ...model.querySettings,
          arrayFormat: ArrayFormat.repeat,
          nestedFormat: NestedFormat.dots,
        },
      }),
      'scripts/mock',
    );
    expect(repeated).toContain(
      '--validator-query-array-format=repeat --validator-form-array-format=repeat --validator-query-object-format=dots --validator-form-object-format=dots',
    );
  });

  it('names the same Steady command in the test script error message', () => {
    expect(requireContent(buildFiles(model), 'scripts/test')).toContain(
      '-- steady path/to/your.openapi.yml --host 127.0.0.1 -p $MOCK_PORT --validator-query-array-format=comma',
    );
  });

  it('loops the Python versions and Pydantic majors in the uv test, skipping v1 on 3.14', () => {
    const testScript = requireContent(buildFiles(model, { useUv: true }), 'scripts/test');

    expect(testScript).toContain('PY_VERSION_MIN=">=3.9.0"\nPY_VERSION_MAX=">=3.14.0"\n');
    expect(testScript).toContain('uv run --isolated --all-extras pytest "$@"');
    expect(testScript).toContain('if [[ "$UV_PYTHON" != "$PY_VERSION_MAX" ]]; then');
    expect(testScript).toContain('uv run --isolated --all-extras --group=pydantic-v1 pytest "$@"');
    expect(testScript).toContain('UV_PYTHON="$PY_VERSION_MIN" run_tests "$@"');
    expect(testScript).toContain('UV_PYTHON="$PY_VERSION_MAX" run_tests "$@"');
  });

  it('takes the loop bounds from python_version_range and runs Pydantic v1 on every bound under a cap', () => {
    const testScript = requireContent(
      buildFiles(model, { useUv: true, pythonVersionRange: '>=3.10, <3.13' }),
      'scripts/test',
    );

    expect(testScript).toContain('PY_VERSION_MIN=">=3.10.0"\nPY_VERSION_MAX=">=3.12.0"\n');
    expect(testScript).not.toContain('"$PY_VERSION_MAX" ]]');
    expect(testScript).toContain(
      '    echo "==> Running tests with Pydantic v1"\n' +
        '    uv run --isolated --all-extras --group=pydantic-v1 pytest "$@"\n}',
    );
  });

  it('skips Pydantic v1 on the highest Python only when that is 3.14, where it is unsupported', () => {
    const testScript = requireContent(
      buildFiles(model, { useUv: true, pythonVersionRange: '>=3.10' }),
      'scripts/test',
    );

    expect(testScript).toContain('PY_VERSION_MIN=">=3.10.0"\nPY_VERSION_MAX=">=3.14.0"\n');
    expect(testScript).toContain('if [[ "$UV_PYTHON" != "$PY_VERSION_MAX" ]]; then');
  });

  it('runs the Python tests with DEFER_PYDANTIC_BUILD off, in both forms', () => {
    for (const files of [buildFiles(model), buildFiles(model, { useUv: true })]) {
      expect(requireContent(files, 'scripts/test')).toContain(
        'export DEFER_PYDANTIC_BUILD=false\n',
      );
    }
  });

  it('starts every script with its shebang, then the file header, and the docs formatter with it', () => {
    const files = buildFiles(model, {}, 'Copyright Acme.');

    for (const path of [
      'scripts/bootstrap',
      'scripts/format',
      'scripts/lint',
      'scripts/mock',
      'scripts/test',
    ]) {
      expect(requireContent(files, path).split('\n').slice(0, 4)).toEqual([
        '#!/usr/bin/env bash',
        '',
        '# Copyright Acme.',
        '',
      ]);
    }
    expect(requireContent(files, 'scripts/utils/ruffen-docs.py').split('\n').slice(0, 2)).toEqual([
      '# Copyright Acme.',
      '',
    ]);
    expect(
      requireContent(buildFiles(model), 'scripts/lint').startsWith('#!/usr/bin/env bash\n\nset -e'),
    ).toBe(true);
  });

  it('writes a docs formatter that ruff leaves unchanged', async () => {
    const file = {
      path: 'scripts/utils/ruffen-docs.py',
      content: requireContent(buildFiles(model), 'scripts/utils/ruffen-docs.py'),
    };

    expect((await new RuffFormatter().format(file)).content).toBe(file.content);
  });

  it('writes a CI file with lint, build and test jobs and no hosted step', () => {
    for (const files of [buildFiles(model), buildFiles(model, { useUv: true })]) {
      const ci = requireContent(files, '.github/workflows/ci.yml');

      expect(ci).toMatch(/^name: CI\n/);
      for (const job of ['lint', 'build', 'test']) {
        expect(ci).toContain(`\n  ${job}:\n`);
      }
      expect(ci).not.toContain('depot');
      expect(ci).not.toContain('id-token');
      expect(ci).toContain('runs-on: ubuntu-latest');
    }
  });

  it('marks the shell scripts executable, as the references do, and nothing else', () => {
    for (const files of [buildFiles(model), buildFiles(model, { useUv: true })]) {
      const executablePaths = files
        .filter((file) => file.isExecutable === true)
        .map((file) => file.path);

      expect(executablePaths).toEqual([
        'scripts/bootstrap',
        'scripts/format',
        'scripts/lint',
        'scripts/mock',
        'scripts/test',
      ]);
    }
  });

  it('calls the scripts directly, with no bash in front (L ci.yml:38,101,104, A scripts/test:33)', () => {
    for (const files of [buildFiles(model), buildFiles(model, { useUv: true })]) {
      const ci = requireContent(files, '.github/workflows/ci.yml');

      for (const script of ['lint', 'bootstrap', 'test']) {
        expect(ci).toContain(`run: ./scripts/${script}\n`);
      }
      expect(ci).not.toContain('run: bash');
      expect(requireContent(files, 'scripts/test')).toContain('  ./scripts/mock --daemon\n');
      expect(requireContent(files, 'scripts/test')).not.toContain('bash ./scripts');
    }
  });

  it('check-no-hosted-stainless passes on every written file', () => {
    for (const [form, files] of [
      ['rye', buildFiles(model, {}, 'Copyright Acme.')],
      ['uv', buildFiles(model, { useUv: true }, 'Copyright Acme.')],
    ] as const) {
      for (const file of files) {
        const path = join(temporaryRoot, form, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.content);
      }
    }

    const checkerOutput = execFileSync(
      process.execPath,
      [hostedStainlessChecker, '--root', temporaryRoot, '--sdk-output'],
      { encoding: 'utf8' },
    );

    expect(checkerOutput).toContain('No hosted-Stainless identifiers');
  });
});
