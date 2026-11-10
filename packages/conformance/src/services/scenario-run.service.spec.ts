import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { ToolchainKind } from '@stainlex/writer-kit';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it, type Mock, vi } from 'vitest';

import { createConformanceModule } from '../conformance.module.js';
import { createByteCycle } from '../constants/byte-cycle.constant.js';
import { runsDirectoryName } from '../constants/conformance-run.constant.js';
import { CallMode } from '../enums/call-mode.enum.js';
import { ContractRow } from '../enums/contract-row.enum.js';
import { FileSource } from '../enums/file-source.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import { ScenarioInvalidException } from '../exceptions/scenario-invalid.exception.js';
import type { IDriverReport } from '../interfaces/i-driver-report.js';
import type { IDriverRunOutcome } from '../interfaces/i-driver-run-outcome.js';
import type { IDriverRunRequest } from '../interfaces/i-driver-run-request.js';
import type { ILoadedScenario } from '../interfaces/i-loaded-scenario.js';
import type { IScenario } from '../interfaces/i-scenario.js';
import type { IScenarioResult } from '../interfaces/i-scenario-result.js';
import type { IScenarioRunContext } from '../interfaces/i-scenario-run-context.js';
import type { IDriverRunner } from '../ports/driver-runner.port.js';

const { yamlSourceService } = createSourcePositionsModule();

/** A fake driver run: a spy, so a test can read the request it was given. */
type FakeDriverRun = Mock<IDriverRunner['run']>;

/** The run context every test uses. */
const context: IScenarioRunContext = {
  target: 'typescript',
  fixtureDirectory: '/fixtures/basic',
  executable: '/runtimes/node',
  runCommand: {
    command: '/fixtures/basic/build/conformance/src/driver.js',
    toolchain: ToolchainKind.nodePackage,
    args: [],
  },
};

/** The report a driver writes when the scenario's one call returned `{ id: 'a' }`. */
const matchingReport: IDriverReport = {
  outcomes: [{ result: { id: 'a' } }],
  requestedOrigins: ['https://api.conformance.invalid'],
  refusedOrigins: [],
  faults: [],
  logs: [],
};

/**
 * Builds the `harness/smoke` scenario: one `GET /items` answered `200 { id: 'a' }`.
 *
 * @param overrides - the scenario fields that differ.
 * @returns the loaded scenario.
 */
function loadedScenario(overrides: Partial<IScenario> = {}): ILoadedScenario {
  const scenario: IScenario = {
    fixture: 'basic',
    description: 'One call, one request.',
    client: {
      options: { api_key: 'k', max_retries: 0 },
      env: { STAINLEX_TEST: '1' },
    },
    routes: [
      {
        method: 'GET',
        path: '/items',
        responses: [{ action: ScriptedAction.respond, status: 200, body: { id: 'a' } }],
      },
    ],
    calls: [{ target: 'items.list', args: { limit: 1 }, mode: CallMode.await }],
    expect: {
      requests: [{ method: 'GET', path: '/items' }],
      outcomes: [{ result: { id: 'a' } }],
    },
    divergences: [],
    ...overrides,
  };
  return {
    row: ContractRow.harness,
    id: 'smoke',
    path: 'packages/conformance/scenarios/harness/smoke.yml',
    scenario,
  };
}

/**
 * Builds a fake driver run that, as an SDK would, fetches the real scripted server and then returns a
 * canned outcome.
 *
 * @param outcome - the outcome fields that differ from a clean exit with {@link matchingReport}.
 * @param paths - the paths it requests, in order.
 * @returns the run, a spy.
 */
function fakeRun(
  outcome: Partial<IDriverRunOutcome> = {},
  paths: readonly string[] = ['/items'],
): FakeDriverRun {
  return vi.fn(async (request: IDriverRunRequest): Promise<IDriverRunOutcome> => {
    for (const path of paths) {
      const response = await fetch(`${request.input.serverOrigin}${path}`);
      await response.text();
    }
    return {
      reportText: JSON.stringify(matchingReport),
      exitCode: 0,
      isTimedOut: false,
      outputExcerpt: 'driver output tail',
      ...outcome,
    };
  });
}

/**
 * Runs one scenario through the module's service with the given driver run.
 *
 * @param run - the driver runner's `run`.
 * @param loaded - the scenario; {@link loadedScenario} by default.
 * @returns the result.
 */
function runScenario(
  run: IDriverRunner['run'],
  loaded: ILoadedScenario = loadedScenario(),
): Promise<IScenarioResult> {
  const { scenarioRunService } = createConformanceModule(yamlSourceService, { run });
  return scenarioRunService.run(loaded, context);
}

/**
 * @param run - a fake driver run that has been called once.
 * @returns the request it was given.
 */
function firstRequest(run: FakeDriverRun): IDriverRunRequest {
  const [request] = run.mock.calls[0] ?? [];
  if (request === undefined) {
    throw new Error('the runner was not called');
  }
  return request;
}

describe('ScenarioRunService', () => {
  it('a passing scenario has isPassed true, and its port refuses connections afterwards', async () => {
    const driverRun = fakeRun();

    const result = await runScenario(driverRun);

    expect(result).toEqual({
      id: 'smoke',
      fixture: 'basic',
      row: ContractRow.harness,
      isPassed: true,
      failures: [],
    });
    await expect(fetch(firstRequest(driverRun).input.serverOrigin)).rejects.toThrow();
  });

  it('the input holds the server origin, .conformance.invalid, and the neutral options and calls unchanged', async () => {
    const driverRun = fakeRun();
    const loaded = loadedScenario();

    await runScenario(driverRun, loaded);

    const request = firstRequest(driverRun);
    expect(request.input.serverOrigin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(request.input.fixtureHostSuffix).toBe('.conformance.invalid');
    expect(request.input.clientOptions).toEqual({ api_key: 'k', max_retries: 0 });
    expect(request.input.calls).toEqual([
      { target: 'items.list', args: { limit: 1 }, mode: CallMode.await },
    ]);
    expect(request).toMatchObject({
      directory: '/fixtures/basic',
      runKey: 'harness--smoke',
      command: context.runCommand,
      executable: '/runtimes/node',
      timeoutMs: 60_000,
    });
  });

  it('the runner writes runs/k/files/report.pdf of 1048576 bytes', async () => {
    const fixtureDirectory = await mkdtemp(join(tmpdir(), 'stainlex-run-files-'));
    const driverRun = fakeRun();
    const fileArgument = {
      $file: {
        name: 'report.pdf',
        type: 'application/pdf',
        size: 1_048_576,
        source: FileSource.path,
      },
    };
    const loaded = loadedScenario({
      calls: [
        { target: 'items.list', args: { limit: 1, file: fileArgument }, mode: CallMode.await },
      ],
    });
    const { scenarioRunService } = createConformanceModule(yamlSourceService, { run: driverRun });

    try {
      await scenarioRunService.run(loaded, { ...context, fixtureDirectory });

      const filePath = join(
        fixtureDirectory,
        runsDirectoryName,
        'harness--smoke',
        'files',
        'report.pdf',
      );
      const written = await readFile(filePath);
      expect(written.byteLength).toBe(1_048_576);
      expect(written.equals(createByteCycle(1_048_576))).toBe(true);
      expect(firstRequest(driverRun).input.calls[0]?.args).toEqual({
        limit: 1,
        file: {
          $file: { path: filePath, name: 'report.pdf', type: 'application/pdf', source: 'path' },
        },
      });
      expect(loaded.scenario.calls[0]?.args?.file).toEqual(fileArgument);
    } finally {
      await rm(fixtureDirectory, { recursive: true, force: true });
    }
  });

  it('a file argument without a type is passed without one (extra)', async () => {
    const fixtureDirectory = await mkdtemp(join(tmpdir(), 'stainlex-run-files-'));
    const driverRun = fakeRun();
    const loaded = loadedScenario({
      calls: [
        {
          target: 'items.list',
          args: { file: { $file: { name: 'a.bin', size: 3, source: FileSource.stream } } },
          mode: CallMode.await,
        },
      ],
    });
    const { scenarioRunService } = createConformanceModule(yamlSourceService, { run: driverRun });

    try {
      await scenarioRunService.run(loaded, { ...context, fixtureDirectory });

      const filePath = join(
        fixtureDirectory,
        runsDirectoryName,
        'harness--smoke',
        'files',
        'a.bin',
      );
      expect(firstRequest(driverRun).input.calls[0]?.args).toEqual({
        file: { $file: { path: filePath, name: 'a.bin', source: 'stream' } },
      });
    } finally {
      await rm(fixtureDirectory, { recursive: true, force: true });
    }
  });

  it('the input sets captureLogs only when the client does (M2a task 34)', async () => {
    const quiet = fakeRun();
    const capturing = fakeRun();
    const loaded = loadedScenario();

    await runScenario(quiet, loaded);
    await runScenario(
      capturing,
      loadedScenario({ client: { ...loaded.scenario.client, captureLogs: true } }),
    );

    expect(firstRequest(quiet).input).not.toHaveProperty('captureLogs');
    expect(firstRequest(capturing).input.captureLogs).toBe(true);
  });

  it('the input sets browserLike only when the client does (M2c task 117)', async () => {
    const plain = fakeRun();
    const browserLike = fakeRun();
    const loaded = loadedScenario();

    await runScenario(plain, loaded);
    await runScenario(
      browserLike,
      loadedScenario({ client: { ...loaded.scenario.client, browserLike: true } }),
    );

    expect(firstRequest(plain).input).not.toHaveProperty('browserLike');
    expect(firstRequest(browserLike).input.browserLike).toBe(true);
  });

  it('the environment is exactly client.env', async () => {
    const driverRun = fakeRun();

    await runScenario(driverRun);

    expect(firstRequest(driverRun).environment).toEqual({ STAINLEX_TEST: '1' });
  });

  it("an invalid report fails with 'invalid driver report' and the excerpt", async () => {
    const result = await runScenario(fakeRun({ reportText: '{"outcomes":[]}' }));

    expect(result.isPassed).toBe(false);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain('invalid driver report');
    expect(result.failures[0]).toContain('driver output tail');
  });

  it("a timed-out driver fails with 'driver timed out after 60000 ms'", async () => {
    const result = await runScenario(
      fakeRun({ isTimedOut: true, exitCode: null, reportText: null }),
    );

    expect(result.isPassed).toBe(false);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain('driver timed out after 60000 ms');
    expect(result.failures[0]).toContain('driver output tail');
  });

  it('exit code 3 fails, naming the code', async () => {
    const result = await runScenario(fakeRun({ exitCode: 3 }));

    expect(result.isPassed).toBe(false);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain('driver exited with code 3');
    expect(result.failures[0]).toContain('driver output tail');
  });

  it('a missing report fails, with the excerpt', async () => {
    const result = await runScenario(fakeRun({ reportText: null }));

    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain('driver wrote no report');
    expect(result.failures[0]).toContain('driver output tail');
  });

  it("a report that is not JSON fails with 'invalid driver report: not JSON'", async () => {
    const result = await runScenario(fakeRun({ reportText: '{"outcomes":' }));

    expect(result.failures).toEqual([
      'invalid driver report: not JSON; driver output: driver output tail',
    ]);
  });

  it("a driver with no exit code fails with 'driver did not exit normally'", async () => {
    const result = await runScenario(fakeRun({ exitCode: null }));

    expect(result.failures).toEqual([
      'driver did not exit normally; driver output: driver output tail',
    ]);
  });

  it('a failed driver is not compared: an unexpected request adds no failure', async () => {
    const result = await runScenario(fakeRun({ exitCode: 3 }, ['/items', '/unscripted']));

    expect(result.failures).toEqual([
      'driver exited with code 3; driver output: driver output tail',
    ]);
  });

  it('a divergence naming typescript throws ScenarioInvalidException', async () => {
    const driverRun = fakeRun();
    const loaded = loadedScenario({
      divergences: [
        {
          target: 'typescript',
          editions: ['typescript.2025-10-08'],
          expect: { requests: [], outcomes: [{}] },
        },
      ],
    });

    await expect(runScenario(driverRun, loaded)).rejects.toThrow(ScenarioInvalidException);
    expect(driverRun).not.toHaveBeenCalled();
  });

  it('an unexpected request fails a scenario whose report matches', async () => {
    const result = await runScenario(fakeRun({}, ['/items', '/unscripted']));

    expect(result.isPassed).toBe(false);
    expect(result.failures).toContain('request 1 was unmatched: GET /unscripted');
  });

  it('the server is stopped when the runner throws', async () => {
    let serverOrigin = '';
    const driverRun = async (request: IDriverRunRequest): Promise<IDriverRunOutcome> => {
      serverOrigin = request.input.serverOrigin;
      await (await fetch(`${serverOrigin}/items`)).text();
      throw new Error('spawn failed');
    };

    await expect(runScenario(driverRun)).rejects.toThrow('spawn failed');
    expect(serverOrigin).not.toBe('');
    await expect(fetch(serverOrigin)).rejects.toThrow();
  });
});
