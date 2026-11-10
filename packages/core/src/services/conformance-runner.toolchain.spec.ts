import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  ContractRow,
  type ILoadedScenario,
  type IScenarioResult,
  type IScenarioRunContext,
} from '@stainlex/conformance';
import type { ISdkModel } from '@stainlex/sdk-model';
import {
  type IConformanceDriver,
  type IToolchain,
  type IToolCommand,
  ToolchainKind,
} from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { externalToolchains } from '../constants/external-toolchains.constant.js';
import { ConformanceRuntimeInvalidException } from '../exceptions/conformance-runtime-invalid.exception.js';
import { ToolchainNotFoundException } from '../exceptions/toolchain-not-found.exception.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IChildProcessRequest } from '../interfaces/i-child-process-request.js';
import type { IConformanceRunnerParts } from '../interfaces/i-conformance-runner-parts.js';
import { buildAcmeSdkModel } from './acme-model.spec-support.js';
import { ConformanceRunnerService } from './conformance-runner.service.js';

/** Where the stub toolchain says Python is installed. */
const stubPythonExecutable = join('/toolchains', 'python3');

/** A toolchain with stainlex's own Node and a stub Python, and nothing else installed. */
const pythonToolchain: IToolchain = {
  resolve: (kind) => {
    if (kind === ToolchainKind.nodePackage) {
      return process.execPath;
    }
    if (kind === ToolchainKind.python) {
      return stubPythonExecutable;
    }
    throw new ToolchainNotFoundException(externalToolchains[kind]);
  },
};

/** A toolchain with only stainlex's own Node: Python is not installed. */
const nodeOnlyToolchain: IToolchain = {
  resolve: (kind) => {
    if (kind === ToolchainKind.nodePackage) {
      return process.execPath;
    }
    throw new ToolchainNotFoundException(externalToolchains[kind]);
  },
};

/** The stub Python driver's compile command: byte-compiles its sources with the Python it runs on. */
const pythonCompileCommand: IToolCommand = {
  command: 'compileall',
  toolchain: ToolchainKind.python,
  args: ['-m', 'compileall', '-q', 'conformance'],
};

/** A stub `python` driver: one script, compiled and run on the Python toolchain. */
const pythonDriver: IConformanceDriver = {
  target: 'python',
  compileCommand: () => pythonCompileCommand,
  files: () => [{ path: 'conformance/driver.py', content: '# the driver\n' }],
  runCommand: (directory) => ({
    command: join(directory, 'conformance', 'driver.py'),
    toolchain: ToolchainKind.python,
    args: [],
  }),
};

/** The one scenario the stub driver runs. */
const scenario: ILoadedScenario = {
  row: ContractRow.harness,
  id: 'smoke',
  path: 'packages/conformance/scenarios/harness/smoke.yml',
  scenario: {
    fixture: 'basic',
    description: 'smoke',
    client: {},
    routes: [],
    calls: [],
    expect: { requests: [], outcomes: [] },
    divergences: [],
  },
};

/** What the fake parts record. */
interface IToolchainRecorded {
  /** The builds asked for. */
  builds: IBuildRequest[];
  /** The compile commands run. */
  compiles: IChildProcessRequest[];
  /** The context of each scenario run. */
  contexts: IScenarioRunContext[];
}

/** Fake parts over a toolchain, and what they record. */
interface IToolchainFakeParts {
  /** The parts to construct the service with. */
  parts: IConformanceRunnerParts;
  /** What the fakes record. */
  recorded: IToolchainRecorded;
}

/**
 * A `python` driver plugs into the conformance runner through `IToolchain` (M4 task 315): its compile
 * and run commands run on the executable the toolchain resolves, never `process.execPath`.
 */
describe('ConformanceRunnerService, a driver on another toolchain', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-conformance-toolchain-'));
  let model: ISdkModel;
  let counter = 0;

  beforeAll(async () => {
    model = await buildAcmeSdkModel();
  });

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  /**
   * Builds parts whose every collaborator is a recording fake, over a fresh directory.
   *
   * @param toolchain - the toolchain the runner resolves executables through.
   * @returns the parts and what they record.
   */
  function createParts(toolchain: IToolchain): IToolchainFakeParts {
    counter += 1;
    const recorded: IToolchainRecorded = { builds: [], compiles: [], contexts: [] };
    const parts: IConformanceRunnerParts = {
      buildWithModel: (request) => {
        recorded.builds.push(request);
        return Promise.resolve({
          outcome: {
            diagnostics: [],
            isFailing: false,
            writtenTargets: [],
            failedTargets: [],
            error: null,
          },
          model,
        });
      },
      loadScenarios: () => Promise.resolve([scenario]),
      runScenario: (loaded, context): Promise<IScenarioResult> => {
        recorded.contexts.push(context);
        return Promise.resolve({
          id: loaded.id,
          fixture: loaded.scenario.fixture,
          row: loaded.row,
          isPassed: true,
          failures: [],
        });
      },
      runChildProcess: (request) => {
        recorded.compiles.push(request);
        return Promise.resolve({
          exitCode: 0,
          signal: null,
          timedOut: false,
          spawnError: null,
          stdout: '',
          stderr: '',
          output: '',
          outputHead: '',
          outputChars: 0,
          isOutputCut: false,
        });
      },
      resolveInstalledPath: (_target, specifier) => join('/installed', specifier),
      toolchain,
      drivers: [pythonDriver],
      fixturesDirectory: join(temporaryRoot, `run-${counter}`, 'fixtures'),
      builtFixturesDirectory: join(temporaryRoot, `run-${counter}`, '.fixtures'),
      cpuCount: 2,
      compileTimeoutMs: 1_000,
    };
    return { parts, recorded };
  }

  it('compiles and runs the driver on the resolved Python, its compile args given directly', async () => {
    const { parts, recorded } = createParts(pythonToolchain);

    const report = await new ConformanceRunnerService(parts).run({
      target: 'python',
      scenarioPatterns: ['smoke'],
      runtime: null,
      isIsolated: false,
    });

    const fixtureRoot = join(parts.builtFixturesDirectory, 'basic');
    expect(report.isFailing).toBe(false);
    expect(recorded.compiles.map(({ command, args, cwd }) => ({ command, args, cwd }))).toEqual([
      { command: stubPythonExecutable, args: pythonCompileCommand.args, cwd: fixtureRoot },
    ]);
    expect(recorded.contexts).toEqual([
      {
        target: 'python',
        fixtureDirectory: fixtureRoot,
        executable: stubPythonExecutable,
        runCommand: pythonDriver.runCommand(fixtureRoot),
      },
    ]);
  });

  it('a Python that is not installed is Toolchain/NotFound before any fixture is built', async () => {
    const { parts, recorded } = createParts(nodeOnlyToolchain);

    const running = new ConformanceRunnerService(parts).run({
      target: 'python',
      scenarioPatterns: null,
      runtime: null,
      isIsolated: false,
    });

    await expect(running).rejects.toThrow(ToolchainNotFoundException);
    await expect(running).rejects.toThrow('STAINLEX_TOOLCHAIN_PYTHON');
    await expect(running).rejects.toMatchObject({
      diagnosticCode: 'Toolchain/NotFound',
      exitCode: 1,
    });
    expect(recorded.builds).toEqual([]);
    expect(recorded.compiles).toEqual([]);
  });

  it('--runtime is refused for a driver that does not run on Node, before any fixture is built', async () => {
    const { parts, recorded } = createParts(pythonToolchain);

    const running = new ConformanceRunnerService(parts).run({
      target: 'python',
      scenarioPatterns: null,
      runtime: join(temporaryRoot, 'bun.exe'),
      isIsolated: false,
    });

    await expect(running).rejects.toThrow(ConformanceRuntimeInvalidException);
    await expect(running).rejects.toThrow(
      '--runtime applies only to a driver that runs on Node, and the python driver runs on python',
    );
    expect(recorded.builds).toEqual([]);
  });
});
