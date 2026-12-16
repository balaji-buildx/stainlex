import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  DiagnosticSeverity,
  diagnosticCatalogue,
} from '@stainlex/diagnostics';
import { GitRepositoryService } from '@stainlex/repo';
import { type IToolchain, ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import {
  pythonBaselineCheckCommands,
  pythonBaselineTests,
} from '../constants/baseline-test-layouts.constant.js';
import { pinnedPyrightVersion } from '../constants/pyright-toolchain.constant.js';
import type { IBaselineCompileRequest } from '../interfaces/i-baseline-compile-request.js';
import type { IBaselineTestFailure } from '../interfaces/i-baseline-test-failure.js';
import type { ISurfaceReader } from '../ports/surface-reader.port.js';
import {
  commitBaseline,
  machineToolchain,
  RecordingProcessRunner,
  writeTextFiles,
} from './baseline-check.spec-support.js';
import { BaselineCompileCheckService } from './baseline-compile-check.service.js';
import { parsePyrightCheckFailures } from './parse-pyright-check-failures.js';

const limits = { timeoutMs: 120_000, outputLimitChars: 100_000 };

/** A Python reader for the spec: Python's layout and pyright's parser. */
const pythonReader: ISurfaceReader = {
  target: 'python',
  baselineTests: pythonBaselineTests,
  read: () => Promise.reject(new Error('Not used by this spec.')),
  parseCheckFailures: (output: string): IBaselineTestFailure[] => parsePyrightCheckFailures(output),
};

/**
 * A stand-in pyright, a Node script as the npm package's `index.js` is: `--version` prints the
 * version it is given; a check always reports the deprecation pyright 1.1.414 raises on
 * `tests/utils.py` (SC `10a-diff-breaking-noop.txt`), and an unknown attribute in
 * `tests/test_client.py` only over a tree holding `renamed.txt`.
 *
 * @param version - what `--version` prints after `pyright `.
 * @returns the script's text.
 */
function buildStubPyright(version: string): string {
  return `const { existsSync } = require('node:fs');
const { join } = require('node:path');
if (process.argv.includes('--version')) {
  console.log('pyright ${version}');
  process.exit(0);
}
const at = (file) => join(process.cwd(), file).replaceAll('\\\\', '/');
const generalDiagnostics = [
  { file: at('tests/utils.py'), severity: 'error', rule: 'reportDeprecated', message: 'The function "contextmanager" is deprecated' },
];
if (existsSync('renamed.txt')) {
  generalDiagnostics.push({ file: at('tests/test_client.py'), severity: 'error', rule: 'reportAttributeAccessIssue', message: 'Cannot access attribute "create" for class "Messages"' });
}
console.log(JSON.stringify({ generalDiagnostics }));
process.exit(1);
`;
}

describe('BaselineCompileCheckService against the base output too (H-2 (d), task 1301)', () => {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-base-output-spec-'));
  let caseNumber = 0;

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Makes a directory holding the new output and, when baseline files are given, a repository whose
   * one commit holds them.
   *
   * @param baselineFiles - the baseline commit's files, or `null` for no repository.
   * @param newFiles - the new output's files.
   * @returns the request's two directories.
   */
  function setUpCase(
    baselineFiles: Readonly<Record<string, string>> | null,
    newFiles: Readonly<Record<string, string>>,
  ): Pick<IBaselineCompileRequest, 'newOutputDirectory' | 'repositoryPath'> {
    caseNumber += 1;
    const repositoryPath = join(root, `repository-${String(caseNumber)}`);
    const newOutputDirectory = join(root, `output-${String(caseNumber)}`);
    if (baselineFiles !== null) {
      mkdirSync(repositoryPath, { recursive: true });
      commitBaseline(repositoryPath, baselineFiles);
    }
    writeTextFiles(newOutputDirectory, newFiles);
    return { repositoryPath, newOutputDirectory };
  }

  const pythonFiles: Readonly<Record<string, string>> = {
    'src/sdk/__init__.py': 'class Messages:\n    def create(self) -> None: ...\n',
    'tests/__init__.py': '',
    'tests/utils.py': 'import contextlib\n',
    'tests/test_client.py': 'from sdk import Messages\n',
  };

  /**
   * Builds the service over a recording runner whose pyright is the stand-in script.
   *
   * @param version - the version the stand-in reports.
   * @returns the service, the runner and a fresh collector.
   */
  function createPythonService(version: string): {
    service: BaselineCompileCheckService;
    runner: RecordingProcessRunner;
    collector: DiagnosticCollector;
  } {
    caseNumber += 1;
    const stubPath = join(root, `pyright-${String(caseNumber)}.js`);
    writeFileSync(stubPath, buildStubPyright(version));
    const toolchain: IToolchain = {
      resolve: (kind) =>
        kind === ToolchainKind.pyright ? stubPath : machineToolchain.resolve(kind),
    };
    const runner = new RecordingProcessRunner();
    return {
      service: new BaselineCompileCheckService(
        new GitRepositoryService(runner, 'git'),
        runner,
        toolchain,
        limits,
      ),
      runner,
      collector: new DiagnosticCollector(diagnosticCatalogue),
    };
  }

  it('reports nothing for diff --breaking HEAD HEAD', async () => {
    const { newOutputDirectory } = setUpCase(null, pythonFiles);
    const baseOutputDirectory = join(root, `base-output-${String(caseNumber)}`);
    writeTextFiles(baseOutputDirectory, pythonFiles);
    const { service, collector } = createPythonService(pinnedPyrightVersion);

    const outcome = await service.checkDirectory(
      {
        newOutputDirectory,
        target: 'python',
        reader: pythonReader,
        buildConfigFiles: null,
        checkCommands: pythonBaselineCheckCommands,
      },
      baseOutputDirectory,
      collector,
    );

    expect(outcome.failures).toEqual([]);
    expect(collector.list()).toEqual([]);
  });

  it('reports an error new in the head', async () => {
    const directories = setUpCase(pythonFiles, { ...pythonFiles, 'renamed.txt': '' });
    const { service, collector } = createPythonService(pinnedPyrightVersion);

    const outcome = await service.check(
      {
        ...directories,
        target: 'python',
        reader: pythonReader,
        releaseBranch: 'main',
        buildConfigFiles: null,
        checkCommands: pythonBaselineCheckCommands,
      },
      collector,
    );

    expect(outcome.failures).toEqual([
      {
        testFile: 'tests/test_client.py',
        symbol: 'create',
        message: 'Cannot access attribute "create" for class "Messages"',
      },
    ]);
    expect(collector.list().map(({ code }) => code)).toEqual(['Breaking/BaselineTestFailed']);
  });

  it('warns once when pyright is not the pinned version', async () => {
    const { newOutputDirectory } = setUpCase(null, pythonFiles);
    const baseOutputDirectory = join(root, `base-output-${String(caseNumber)}`);
    writeTextFiles(baseOutputDirectory, pythonFiles);
    const { service, runner, collector } = createPythonService('1.1.414');

    await service.checkDirectory(
      {
        newOutputDirectory,
        target: 'python',
        reader: pythonReader,
        buildConfigFiles: null,
        checkCommands: pythonBaselineCheckCommands,
      },
      baseOutputDirectory,
      collector,
    );

    const [warning, ...others] = collector.list();
    expect(others).toEqual([]);
    expect(warning?.code).toBe('Toolchain/VersionMismatch');
    expect(warning?.severity).toBe(DiagnosticSeverity.warning);
    expect(warning?.target).toBe('python');
    expect(warning?.message).toContain('1.1.414');
    expect(warning?.message).toContain(pinnedPyrightVersion);
    expect(runner.requests.filter(({ args }) => args.includes('--version'))).toHaveLength(1);
  });

  it('pins the pyright that tools/seeds/pyright.txt seeds', () => {
    const seed = readFileSync(
      new URL('../../../../tools/seeds/pyright.txt', import.meta.url),
      'utf8',
    );

    expect(seed).toContain(`pyright@${pinnedPyrightVersion}\n`);
  });
});
