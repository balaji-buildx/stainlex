import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  DiagnosticSeverity,
  diagnosticCatalogue,
} from '@stainlex/diagnostics';
import { GitRepositoryService } from '@stainlex/repo';
import { type IToolCommand, ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  goBaselineCheckCommands,
  goBaselineTests,
} from '../constants/baseline-test-layouts.constant.js';
import { BaselineCheckUnavailableException } from '../exceptions/baseline-check-unavailable.exception.js';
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
import { parseGoCheckFailures } from './parse-go-check-failures.js';
import { TypeScriptSurfaceReader } from './typescript.surface-reader.js';
import { goColdBuildTimeoutMs } from '../../../../test/support/go-build-limit.mjs';

const limits = { timeoutMs: 120_000, outputLimitChars: 100_000 };

/** The command the TypeScript writer declares for its type check (`tsc --noEmit -p tsconfig.json`). */
const tscCommand: IToolCommand = {
  command: 'typescript/bin/tsc',
  toolchain: ToolchainKind.nodePackage,
  args: ['--noEmit', '--pretty', 'false', '-p', 'tsconfig.json'],
};

const tsconfig = JSON.stringify({
  compilerOptions: {
    strict: true,
    noEmit: true,
    module: 'nodenext',
    moduleResolution: 'nodenext',
    target: 'es2022',
    types: [],
  },
  include: ['src', 'tests'],
});

const sdkSource = (method: string): string =>
  `export class Messages { ${method}(text: string): string { return text; } }\n` +
  'export class Client { messages = new Messages(); }\n';

const messagesTest =
  "import { Client } from '../../src/index.js';\n" +
  "export const reply: string = new Client().messages.create('hi');\n";

/** A Go reader for the spec: Go's layout and parser; reading a surface is not what this spec checks. */
const goReader: ISurfaceReader = {
  target: 'go',
  baselineTests: goBaselineTests,
  read: () => Promise.reject(new Error('Not used by this spec.')),
  parseCheckFailures: (output: string): IBaselineTestFailure[] => parseGoCheckFailures(output),
};

/**
 * Fails the Go case with the fix when Go cannot run: the case is the only live proof of the Go
 * parser's commands, so it never skips.
 *
 * @throws Error naming how to install Go.
 */
function requireGo(): void {
  if (spawnSync(machineToolchain.resolve(ToolchainKind.go), ['version']).status !== 0) {
    throw new Error(
      'Go is required by this spec: install Go 1.22 or later and put it on PATH, or set STAINLEX_TOOLCHAIN_GO to the go executable.',
    );
  }
}

/**
 * Lists the scratch directories the check leaves in the system temporary directory.
 *
 * @returns their names.
 */
function listScratchDirectories(): string[] {
  return readdirSync(tmpdir()).filter((name) => name.startsWith('stainlex-baseline-'));
}

describe('BaselineCompileCheckService', () => {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-baseline-spec-'));
  let caseNumber = 0;

  beforeAll(() => {
    mkdirSync(root, { recursive: true });
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Makes a repository holding the baseline files and a directory holding the new output.
   *
   * @param baselineFiles - the baseline commit's files, or `null` for a repository with no commit.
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
    mkdirSync(repositoryPath, { recursive: true });
    if (baselineFiles === null) {
      spawnSync('git', ['init', '-b', 'main'], { cwd: repositoryPath });
    } else {
      commitBaseline(repositoryPath, baselineFiles);
    }
    writeTextFiles(newOutputDirectory, newFiles);
    return { repositoryPath, newOutputDirectory };
  }

  /**
   * Builds the service over a recording runner and a fresh collector.
   *
   * @param startError - makes every command fail to start, when set.
   * @returns the service, the runner and the collector.
   */
  function createService(startError: string | null = null): {
    service: BaselineCompileCheckService;
    runner: RecordingProcessRunner;
    collector: DiagnosticCollector;
  } {
    const runner = new RecordingProcessRunner(startError);
    return {
      service: new BaselineCompileCheckService(
        new GitRepositoryService(runner, 'git'),
        runner,
        machineToolchain,
        limits,
      ),
      runner,
      collector: new DiagnosticCollector(diagnosticCatalogue),
    };
  }

  const typeScriptFiles = (method: string): Record<string, string> => ({
    'tsconfig.json': tsconfig,
    'src/index.ts': sdkSource(method),
  });

  it('fails a baseline test whose method the new output renamed, naming the file and the symbol', async () => {
    const directories = setUpCase(
      { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
      typeScriptFiles('send'),
    );
    const { service, collector } = createService();
    const before = listScratchDirectories();

    const outcome = await service.check(
      {
        ...directories,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        releaseBranch: 'main',
        buildConfigFiles: null,
        checkCommands: [tscCommand],
      },
      collector,
    );

    expect(outcome.checkedFiles).toEqual(['tests/api-resources/messages.test.ts']);
    expect(outcome.failures).toEqual([
      {
        testFile: 'tests/api-resources/messages.test.ts',
        symbol: 'create',
        message: "TS2339: Property 'create' does not exist on type 'Messages'.",
      },
    ]);
    expect(collector.list()).toEqual([
      {
        code: 'Breaking/BaselineTestFailed',
        severity: DiagnosticSeverity.error,
        message:
          "The baseline test tests/api-resources/messages.test.ts (symbol create) no longer type-checks against the new output: TS2339: Property 'create' does not exist on type 'Messages'.",
        location: { spec: null, config: null, surface: null },
        target: 'typescript',
        fix: null,
      },
    ]);
    expect(listScratchDirectories()).toEqual(before);
    expect(existsSync(join(directories.newOutputDirectory, 'tests'))).toBe(false);
  });

  it('passes a baseline test that still type-checks and raises nothing', async () => {
    const directories = setUpCase(
      { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
      typeScriptFiles('create'),
    );
    const { service, collector } = createService();

    const outcome = await service.check(
      {
        ...directories,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        releaseBranch: 'main',
        buildConfigFiles: null,
        checkCommands: [tscCommand],
      },
      collector,
    );

    expect(outcome.failures).toEqual([]);
    expect(collector.list()).toEqual([]);
  });

  it('raises a failure with no file when the check exits non-zero and no baseline test is to blame', async () => {
    const directories = setUpCase(
      { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
      { ...typeScriptFiles('create'), 'src/broken.ts': 'export const broken: number = "x";\n' },
    );
    const { service, collector } = createService();

    const outcome = await service.check(
      {
        ...directories,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        releaseBranch: 'main',
        buildConfigFiles: null,
        checkCommands: [tscCommand],
      },
      collector,
    );

    expect(outcome.failures).toHaveLength(1);
    expect(outcome.failures[0]?.testFile).toBeNull();
    expect(outcome.failures[0]?.message).toContain('exited 2 with no failing baseline test');
    expect(outcome.failures[0]?.message).toContain('src/broken.ts');
    const [diagnostic] = collector.list();
    expect(diagnostic?.code).toBe('Breaking/BaselineTestFailed');
    expect(diagnostic?.message).toContain('The baseline check failed outside the baseline tests');
  });

  it('lumaai-python-6360134a: describes a failure no baseline test is to blame by the errors the reader parsed, the same on every run (parity round 1, M7)', async () => {
    const runCheck = async (): Promise<string | undefined> => {
      const directories = setUpCase(
        { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
        { ...typeScriptFiles('create'), 'src/broken.ts': 'export const broken: number = "x";\n' },
      );
      const { service, collector } = createService();
      const outcome = await service.check(
        {
          ...directories,
          target: 'typescript',
          reader: new TypeScriptSurfaceReader(),
          releaseBranch: 'main',
          buildConfigFiles: null,
          checkCommands: [tscCommand],
        },
        collector,
      );
      return outcome.failures[0]?.message;
    };

    const [first, second] = [await runCheck(), await runCheck()];

    expect(first).toMatch(
      /^typescript\/bin\/tsc exited 2 with no failing baseline test; 1 error in files that are no baseline test: src\/broken\.ts: [^\n]+$/,
    );
    expect(second).toBe(first);
  });

  it('raises a failure with no file when the check crashes before reading any test', async () => {
    const directories = setUpCase(
      { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
      { 'src/index.ts': sdkSource('create') },
    );
    const { service, collector } = createService();

    const outcome = await service.check(
      {
        ...directories,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        releaseBranch: 'main',
        buildConfigFiles: null,
        checkCommands: [{ ...tscCommand, args: ['--noEmit', '-p', 'missing.json'] }],
      },
      collector,
    );

    expect(outcome.failures.map((failure) => failure.testFile)).toEqual([null]);
  });

  it('raises the BaselineMissing note and runs nothing when the repository has no baseline', async () => {
    const directories = setUpCase(null, typeScriptFiles('create'));
    const { service, runner, collector } = createService();
    const commandsBefore = runner.requests.length;

    const outcome = await service.check(
      {
        ...directories,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        releaseBranch: 'main',
        buildConfigFiles: null,
        checkCommands: [tscCommand],
      },
      collector,
    );

    expect(outcome).toEqual({ baselineRevision: null, checkedFiles: [], failures: [] });
    expect(collector.list().map((diagnostic) => [diagnostic.code, diagnostic.severity])).toEqual([
      ['Breaking/BaselineMissing', DiagnosticSeverity.note],
    ]);
    expect(
      runner.requests.slice(commandsBefore).every((request) => request.command === 'git'),
    ).toBe(true);
  });

  it('removes both scratch directories and throws when a command cannot start', async () => {
    const directories = setUpCase(
      { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
      typeScriptFiles('create'),
    );
    const before = listScratchDirectories();
    const { service, collector } = createService('spawn ENOENT');

    await expect(
      service.check(
        {
          ...directories,
          target: 'typescript',
          reader: new TypeScriptSurfaceReader(),
          releaseBranch: 'main',
          buildConfigFiles: null,
          checkCommands: [tscCommand],
        },
        collector,
      ),
    ).rejects.toThrow(BaselineCheckUnavailableException);

    expect(listScratchDirectories()).toEqual(before);
  });

  it("adds the scratch tree's own arguments and variables to each command", async () => {
    const directories = setUpCase(
      { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
      typeScriptFiles('create'),
    );
    const { service, runner, collector } = createService('spawn ENOENT');
    const treeDirectories: string[] = [];

    await expect(
      service.check(
        {
          ...directories,
          target: 'typescript',
          reader: new TypeScriptSurfaceReader(),
          releaseBranch: 'main',
          buildConfigFiles: null,
          checkCommands: [tscCommand],
          commandScope: (treeDirectory) => {
            treeDirectories.push(treeDirectory);
            return Promise.resolve({
              extraArgs: ['--pythonpath', 'venv-python'],
              environment: { PYTHONPATH: join(treeDirectory, 'src') },
            });
          },
        },
        collector,
      ),
    ).rejects.toThrow(BaselineCheckUnavailableException);

    const toolRun = runner.requests.find(({ command }) => command === process.execPath);
    expect(toolRun?.args.slice(-2)).toEqual(['--pythonpath', 'venv-python']);
    expect(toolRun?.environment).toEqual({ PYTHONPATH: join(toolRun?.cwd ?? '', 'src') });
    expect(treeDirectories).toEqual([toolRun?.cwd]);
  });

  it('removes the scratch directory when a package bin is not installed', async () => {
    const directories = setUpCase(
      { ...typeScriptFiles('create'), 'tests/api-resources/messages.test.ts': messagesTest },
      typeScriptFiles('create'),
    );
    const before = listScratchDirectories();
    const { service, collector } = createService();

    await expect(
      service.check(
        {
          ...directories,
          target: 'typescript',
          reader: new TypeScriptSurfaceReader(),
          releaseBranch: 'main',
          buildConfigFiles: null,
          checkCommands: [{ ...tscCommand, command: 'not-a-package/bin/nothing' }],
        },
        collector,
      ),
    ).rejects.toThrow(BaselineCheckUnavailableException);

    expect(listScratchDirectories()).toEqual(before);
  });

  it(
    'runs go vet and a no-match go test over a baseline test whose method was renamed',
    async () => {
      requireGo();
      const goFiles = (method: string): Record<string, string> => ({
        'go.mod': 'module example.com/sdk\n\ngo 1.22\n',
        'client.go': `package sdk\n\ntype Messages struct{}\n\nfunc (m *Messages) ${method}(text string) string { return text }\n\ntype Client struct{ Messages *Messages }\n`,
      });
      const goTest =
        'package sdk\n\nimport "testing"\n\nfunc TestMessages(t *testing.T) {\n\tclient := Client{Messages: &Messages{}}\n\t_ = client.Messages.Make("hi")\n}\n';
      const directories = setUpCase(
        { ...goFiles('Make'), 'client_test.go': goTest },
        goFiles('Send'),
      );
      const { service, collector } = createService();

      const outcome = await service.check(
        {
          ...directories,
          target: 'go',
          reader: goReader,
          releaseBranch: 'main',
          buildConfigFiles: null,
          checkCommands: goBaselineCheckCommands,
        },
        collector,
      );

      expect(outcome.failures).toEqual([
        {
          testFile: 'client_test.go',
          symbol: 'Make',
          message: 'client.Messages.Make undefined (type *Messages has no field or method Make)',
        },
      ]);
    },
    goColdBuildTimeoutMs,
  );

  it('checks the tests of a plain directory, with no repository, and reports no baseline revision', async () => {
    const directories = setUpCase(null, typeScriptFiles('send'));
    const baselineDirectory = join(root, `plain-baseline-${String(caseNumber)}`);
    writeTextFiles(baselineDirectory, {
      'tests/api-resources/messages.test.ts': messagesTest,
    });
    const { service, collector } = createService();

    const outcome = await service.checkDirectory(
      {
        newOutputDirectory: directories.newOutputDirectory,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        buildConfigFiles: null,
        checkCommands: [tscCommand],
      },
      baselineDirectory,
      collector,
    );

    expect(outcome.baselineRevision).toBeNull();
    expect(outcome.failures.map((failure) => failure.symbol)).toEqual(['create']);
    expect(collector.list().map((diagnostic) => diagnostic.code)).toEqual([
      'Breaking/BaselineTestFailed',
    ]);
  });

  it('runs the commands in a check-only config directory when the request builds configs, and still names the test file relative to the output', async () => {
    const directories = setUpCase(null, typeScriptFiles('send'));
    const baselineDirectory = join(root, `config-baseline-${String(caseNumber)}`);
    writeTextFiles(baselineDirectory, {
      'tests/api-resources/messages.test.ts': messagesTest,
    });
    const { service, collector } = createService();
    const before = listScratchDirectories();

    const outcome = await service.checkDirectory(
      {
        newOutputDirectory: directories.newOutputDirectory,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        buildConfigFiles: (sdkPath) => [
          {
            path: 'tsconfig.json',
            bytes: Buffer.from(JSON.stringify({ extends: join(sdkPath, 'tsconfig.json') })),
          },
        ],
        checkCommands: [tscCommand],
      },
      baselineDirectory,
      collector,
    );

    expect(outcome.failures).toEqual([
      {
        testFile: 'tests/api-resources/messages.test.ts',
        symbol: 'create',
        message: "TS2339: Property 'create' does not exist on type 'Messages'.",
      },
    ]);
    expect(listScratchDirectories()).toEqual(before);
  });

  it('keeps the scratch directory out of a failure message that quotes a module path', async () => {
    const directories = setUpCase(
      {
        ...typeScriptFiles('create'),
        'src/index.ts': `${sdkSource('create')}export type Gone = string;
`,
        'tests/models.test.ts':
          "import type * as sdk from '../src/index.js';\nexport type Gone = sdk.Gone;\n",
      },
      typeScriptFiles('send'),
    );
    const { service, collector } = createService();

    const outcome = await service.check(
      {
        ...directories,
        target: 'typescript',
        reader: new TypeScriptSurfaceReader(),
        releaseBranch: 'main',
        buildConfigFiles: null,
        checkCommands: [tscCommand],
      },
      collector,
    );

    expect(outcome.failures).toHaveLength(1);
    expect(outcome.failures[0]?.message).toContain('has no exported member');
    expect(outcome.failures[0]?.message).not.toContain('stainlex-baseline-');
  });
});
