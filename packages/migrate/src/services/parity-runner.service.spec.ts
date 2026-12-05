import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { diagnosticCatalogue, DiagnosticCollector } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { GoSurfaceReader, pythonBaselineCheckCommands } from '@stainlex/surface';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pythonPathVariable } from '../constants/parity-runner.constant.js';
import { pythonWireCommands } from '../constants/wire-recording.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import { ParityCheckStatus } from '../enums/parity-check-status.enum.js';
import { ParityTestRunner } from '../enums/parity-test-runner.enum.js';
import { WireRecordingUnavailableException } from '../exceptions/wire-recording-unavailable.exception.js';
import type { IParityCheckRequest } from '../interfaces/i-parity-check-request.js';
import type { IParityFixtureRequest } from '../interfaces/i-parity-fixture-request.js';
import { createMigrateModule } from '../migrate.module.js';
import type { IParityCheck } from '../ports/parity-check.port.js';
import { exportCheckParts } from './export-check-parts.spec-support.js';
import { ParityRunnerService } from './parity-runner.service.js';
import {
  BareNameToolchain,
  commitRepository,
  createParityModuleParts,
  createParityRunnerParts,
  EmptyPythonSurfaceReader,
  type IParitySpecParts,
  offlineGoSuite,
  parityTestTimeoutMs,
  ScriptedPythonProcessRunner,
  writeFiles,
} from './parity-runner.spec-support.js';
import { InheritingProcessRunner, InstalledWireToolchain } from './wire-recording.spec-support.js';

/** A scripted Go SDK's module file. */
const goModule = 'module example.com/sdk\n\ngo 1.22\n';

/** A scripted Go SDK's client: one method per request, sent with the stdlib client. */
const goClientHead = `package sdk

import (
	"net/http"
	"strings"
)

// Client sends requests to BaseURL.
type Client struct{ BaseURL string }

func (c *Client) send(method string, path string) error {
	req, err := http.NewRequest(method, c.BaseURL+path, strings.NewReader("{}"))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	return res.Body.Close()
}

// Create creates a record.
func (c *Client) Create() error { return c.send("POST", "/v1/records") }
`;

/** The client with the method the new SDK removes. */
const goClient = `${goClientHead}
// Delete deletes a record.
func (c *Client) Delete() error { return c.send("DELETE", "/v1/records/1") }
`;

/**
 * A new SDK with the baseline's surface that behaves differently: `Create` sends `[]` where the
 * baseline sends `{}` (the same length, so `content-length` agrees), and `Delete` sends the same
 * request but then fails.
 */
const goClientChanged = `package sdk

import (
	"errors"
	"net/http"
	"strings"
)

// Client sends requests to BaseURL.
type Client struct{ BaseURL string }

func (c *Client) send(method string, path string, body string) error {
	req, err := http.NewRequest(method, c.BaseURL+path, strings.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	return res.Body.Close()
}

// Create creates a record.
func (c *Client) Create() error { return c.send("POST", "/v1/records", "[]") }

// Delete deletes a record.
func (c *Client) Delete() error {
	if err := c.send("DELETE", "/v1/records/1", "{}"); err != nil {
		return err
	}
	return errors.New("the new SDK rejects deletes")
}
`;

/** A new SDK whose `Create` ends the test process, so its run fails naming no failing test. */
const goClientExiting = goClient
  .replace('"net/http"', '"net/http"\n\t"os"')
  .replace(
    'func (c *Client) Create() error { return c.send("POST", "/v1/records") }',
    'func (c *Client) Create() error {\n\tif c != nil {\n\t\tos.Exit(3)\n\t}\n\treturn c.send("POST", "/v1/records")\n}',
  );

/** A test file's opening: the client pointed at the mock's origin. */
const goTestHead = `package sdk

import (
	"os"
	"testing"
)

func client() *Client { return &Client{BaseURL: os.Getenv("TEST_API_BASE_URL")} }

func TestCreate(t *testing.T) {
	if err := client().Create(); err != nil {
		t.Fatal(err)
	}
}
`;

/** The baseline's tests: one per method. */
const goTest = `${goTestHead}
func TestDelete(t *testing.T) {
	if err := client().Delete(); err != nil {
		t.Fatal(err)
	}
}
`;

/** Tests that all skip, as hypeman-go 0.21.0's mock tests do. */
const goSkippedTest = `package sdk

import "testing"

func TestCreate(t *testing.T) { t.Skip("the mock tests are skipped") }
`;

/** A test that runs and passes but never calls the mock: a suite that genuinely sends nothing. */
const goSilentTest = `package sdk

import "testing"

func TestNothing(t *testing.T) {}
`;

/** A test that fails against either SDK. */
const goFailingTest = `
func TestFailing(t *testing.T) { t.Fatal("this test fails against every SDK") }
`;

/** A src-layout Python SDK with one test, which the scripted runner never runs for real. */
const pythonFiles: Readonly<Record<string, string>> = {
  'src/acme/__init__.py': '',
  'tests/__init__.py': '',
  'tests/test_wire.py': 'def test_x():\n    pass\n',
};

/** The same Python SDK in a flat layout: the package sits at the tree's root. */
const flatPythonFiles: Readonly<Record<string, string>> = {
  'acme/__init__.py': '',
  'tests/__init__.py': '',
  'tests/test_wire.py': 'def test_x():\n    pass\n',
};

/** The baseline SDK, R0. */
const goBaseline: Readonly<Record<string, string>> = {
  'go.mod': goModule,
  'client.go': goClient,
  'client_test.go': goTest,
};

/** The runner's parts on the developer's Go. */
const createGoParts = (): IParitySpecParts => {
  const processRunner = new InheritingProcessRunner();
  const toolchain = new InstalledWireToolchain(null);
  return {
    processRunner,
    toolchain,
    readers: [new GoSurfaceReader(toolchain, processRunner)],
    suites: [offlineGoSuite],
  };
};

/**
 * A Python runner on the scripted runner, which needs no venv.
 *
 * @param processRunner - the scripted runner.
 * @returns the service.
 */
const createPythonService = (processRunner: ScriptedPythonProcessRunner): ParityRunnerService =>
  new ParityRunnerService(
    createParityRunnerParts({
      processRunner,
      toolchain: new BareNameToolchain(),
      readers: [new EmptyPythonSurfaceReader()],
      suites: [
        {
          target: 'python',
          testRunner: ParityTestRunner.pytest,
          checkCommands: pythonBaselineCheckCommands,
          wireCommands: pythonWireCommands,
          baselineSuiteFiles: [],
          environment: {},
        },
      ],
    }),
  );

describe('ParityRunnerService (M7 task 631)', () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-parity-runner-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Writes a tree under the spec's root.
   *
   * @param name - the tree's directory name.
   * @param files - its files.
   * @returns its path.
   */
  const writeTree = (name: string, files: Readonly<Record<string, string>>): string => {
    const directory = join(root, name);
    mkdirSync(directory);
    writeFiles(directory, files);
    return directory;
  };

  /**
   * A parity check request on two Python trees of one src-layout package.
   *
   * @param name - names both trees.
   * @returns the request.
   */
  const createPythonRequest = (name: string): IParityCheckRequest => ({
    target: 'python',
    baselineDirectory: writeTree(`${name}-baseline`, pythonFiles),
    headDirectory: writeTree(`${name}-head`, pythonFiles),
    specPath: 'scripted.yml',
    idempotencyHeader: null,
    writerCheck: null,
    testToolchain: null,
  });

  /**
   * A fixture run's request on a Go repository.
   *
   * @param name - the fixture's name, which also names its result's directory.
   * @param repositoryPath - the repository.
   * @param headDirectory - the new SDK.
   * @returns the request, with a fresh collector.
   */
  const createFixtureRequest = (
    name: string,
    repositoryPath: string,
    headDirectory: string,
  ): IParityFixtureRequest => ({
    fixture: name,
    target: 'go',
    repositoryPath,
    baselineRef: 'refs/tags/v1.0.0',
    headDirectory,
    specPath: 'scripted.yml',
    idempotencyHeader: null,
    writerCheck: null,
    testToolchain: null,
    resultPath: join(root, `${name}-result`, 'parity-result.json'),
    collector: new DiagnosticCollector(diagnosticCatalogue),
  });

  it(
    'raises one PublicSurfaceChanged per failing item, check 1 and check 2, for a removed method',
    async () => {
      const repositoryPath = writeTree('removed-repository', goBaseline);
      commitRepository(repositoryPath, 'v1.0.0');
      const headDirectory = writeTree('removed-head', {
        'go.mod': goModule,
        'client.go': goClientHead,
        'client_test.go': goTestHead,
      });
      const service = new ParityRunnerService(createParityRunnerParts(createGoParts()));
      const request = createFixtureRequest('removed', repositoryPath, headDirectory);

      const result = await service.run(request);

      expect(result.baselineRevision).toMatch(/^[0-9a-f]{40}$/);
      const compileDetail =
        'it no longer compiles against the new SDK (symbol Delete): client().Delete undefined (type *Client has no field or method Delete)';
      expect(result).toEqual({
        fixture: 'removed',
        target: 'go',
        baselineRef: 'refs/tags/v1.0.0',
        baselineRevision: result.baselineRevision,
        hasParity: false,
        checks: [
          { check: ParityCheckKind.compiledTests, status: ParityCheckStatus.failed, reason: null },
          { check: ParityCheckKind.surface, status: ParityCheckStatus.failed, reason: null },
          {
            check: ParityCheckKind.wire,
            status: ParityCheckStatus.notRun,
            reason: "check 1's compile step failed, so the baseline's tests cannot run",
          },
        ],
        differences: [
          {
            check: ParityCheckKind.compiledTests,
            subject: 'client_test.go',
            detail: compileDetail,
          },
          {
            check: ParityCheckKind.surface,
            subject: 'Client#Delete',
            detail: 'Client#Delete was removed',
          },
        ],
        checkedFiles: ['client_test.go'],
        failingOnBaseline: [],
      });
      expect(
        request.collector.list().map(({ code, severity, message }) => [code, severity, message]),
      ).toEqual([
        [
          'Parity/PublicSurfaceChanged',
          'error',
          `Parity check 1 (compiledTests) finds a difference in the go SDK of removed at client_test.go: ${compileDetail}.`,
        ],
        [
          'Parity/PublicSurfaceChanged',
          'error',
          'Parity check 2 (surface) finds a difference in the go SDK of removed at Client#Delete: Client#Delete was removed.',
        ],
      ]);
      expect(readFileSync(request.resultPath, 'utf8')).toBe(`${JSON.stringify(result, null, 2)}\n`);
    },
    parityTestTimeoutMs,
  );

  it('raises BaselineMissing for an absent tag', async () => {
    const repositoryPath = writeTree('untagged-repository', goBaseline);
    commitRepository(repositoryPath, null);
    const headDirectory = writeTree('untagged-head', goBaseline);
    const service = new ParityRunnerService(createParityRunnerParts(createGoParts()));
    const request = createFixtureRequest('untagged', repositoryPath, headDirectory);

    const result = await service.run(request);

    const reason = 'the baseline ref refs/tags/v1.0.0 is missing';
    expect(result).toEqual({
      fixture: 'untagged',
      target: 'go',
      baselineRef: 'refs/tags/v1.0.0',
      baselineRevision: null,
      hasParity: false,
      checks: [
        { check: ParityCheckKind.compiledTests, status: ParityCheckStatus.notRun, reason },
        { check: ParityCheckKind.surface, status: ParityCheckStatus.notRun, reason },
        { check: ParityCheckKind.wire, status: ParityCheckStatus.notRun, reason },
      ],
      differences: [],
      checkedFiles: [],
      failingOnBaseline: [],
    });
    expect(
      request.collector.list().map(({ code, severity, message }) => [code, severity, message]),
    ).toEqual([
      [
        'Parity/BaselineMissing',
        'error',
        'The go parity baseline refs/tags/v1.0.0 of untagged cannot be built: its ref cannot be found.',
      ],
    ]);
    expect(readFileSync(request.resultPath, 'utf8')).toBe(`${JSON.stringify(result, null, 2)}\n`);
  });

  it(
    'implements IParityCheck for adopt',
    async () => {
      const parityCheck: IParityCheck = new ParityRunnerService(
        createParityRunnerParts(createGoParts()),
      );
      const request: IParityCheckRequest = {
        target: 'go',
        baselineDirectory: writeTree('adopt-baseline', goBaseline),
        headDirectory: writeTree('adopt-head', goBaseline),
        specPath: 'scripted.yml',
        idempotencyHeader: null,
        writerCheck: null,
        testToolchain: null,
      };

      expect(await parityCheck.check(request)).toEqual([]);
      const { parityRunnerService } = createMigrateModule(
        createConfigModule(createSourcePositionsModule().yamlSourceService),
        exportCheckParts,
        { now: (): Date => new Date(0) },
        createParityModuleParts(),
      );
      expect(parityRunnerService).toBeInstanceOf(ParityRunnerService);
    },
    parityTestTimeoutMs,
  );

  it('type-checks a flat-layout head with the tree root, and each run with only its own import root', async () => {
    const pythonRunner = new ScriptedPythonProcessRunner(null);
    const baselineDirectory = writeTree('flat-baseline', pythonFiles);
    const headDirectory = writeTree('flat-head', flatPythonFiles);

    await expect(
      createPythonService(pythonRunner).check({
        target: 'python',
        baselineDirectory,
        headDirectory,
        specPath: 'scripted.yml',
        idempotencyHeader: null,
        writerCheck: null,
        testToolchain: null,
      }),
    ).rejects.toThrow(WireRecordingUnavailableException);

    const pyrightRun = pythonRunner.requests.find(({ args }) => args.includes('--outputjson'));
    const pytestRun = pythonRunner.requests.find(({ args }) => args.includes('pytest'));
    expect(pyrightRun?.environment[pythonPathVariable]).toBe(pyrightRun?.cwd);
    expect(pyrightRun?.cwd).not.toBe(headDirectory);
    expect(pytestRun?.environment[pythonPathVariable]).toBe(join(baselineDirectory, 'src'));
  });

  it(
    'raises a baseline suite that fails at start-up instead of comparing an empty recording',
    async () => {
      const goParts = createGoParts();
      const brokenBaseline = writeTree('broken-baseline', {
        ...goBaseline,
        'client.go': goClient.replace(
          'return c.send("POST", "/v1/records")',
          'return undefinedSender',
        ),
      });
      const goRequest: IParityCheckRequest = {
        target: 'go',
        baselineDirectory: brokenBaseline,
        headDirectory: writeTree('broken-head', goBaseline),
        specPath: 'scripted.yml',
        idempotencyHeader: null,
        writerCheck: null,
        testToolchain: null,
      };
      const pythonRunner = new ScriptedPythonProcessRunner(null);
      const pythonRequest = createPythonRequest('xdist');
      const skippedFiles = {
        'go.mod': goModule,
        'client.go': goClient,
        'client_test.go': goSkippedTest,
      };

      const goFailure: unknown = await new ParityRunnerService(createParityRunnerParts(goParts))
        .check(goRequest)
        .catch((error: unknown) => error);
      expect(goFailure).toBeInstanceOf(WireRecordingUnavailableException);
      expect(String(goFailure)).toMatch(
        /The wire recording could not run go on the baseline SDK: it exited 1 before its tests ran: .*undefined: undefinedSender.*\[build failed\]/,
      );
      await expect(createPythonService(pythonRunner).check(pythonRequest)).rejects.toThrow(
        'The wire recording could not run pytest on the baseline SDK: it exited 4 (usage error): ERROR: usage: python -m pytest [options] [file_or_dir] [file_or_dir] [...] python -m pytest: error: unrecognized arguments: -n.',
      );
      const pytestRun = pythonRunner.requests.find(({ args }) => args.includes('pytest'));
      expect(pytestRun?.environment[pythonPathVariable]).toBe(
        join(pythonRequest.baselineDirectory, 'src'),
      );
      const pyrightRun = pythonRunner.requests.find(({ args }) => args.includes('--outputjson'));
      expect(pyrightRun?.args).toEqual([
        '--outputjson',
        '--pythonpath',
        'python',
        join(pyrightRun?.cwd ?? '', 'tests/__init__.py'),
      ]);
      expect(pyrightRun?.environment[pythonPathVariable]).toBe(join(pyrightRun?.cwd ?? '', 'src'));
      expect(
        await new ParityRunnerService(createParityRunnerParts(createGoParts())).check({
          ...goRequest,
          baselineDirectory: writeTree('skipped-baseline', skippedFiles),
          headDirectory: writeTree('skipped-head', skippedFiles),
        }),
      ).toEqual([
        {
          check: ParityCheckKind.wire,
          subject: 'the parity check',
          detail:
            'it did not run, so it proves nothing: the baseline suite skipped every test (it exited 0 and sent no request)',
        },
      ]);
      const silentFiles = { ...skippedFiles, 'client_test.go': goSilentTest };
      expect(
        await new ParityRunnerService(createParityRunnerParts(createGoParts())).check({
          ...goRequest,
          baselineDirectory: writeTree('silent-baseline', silentFiles),
          headDirectory: writeTree('silent-head', silentFiles),
        }),
      ).toEqual([
        {
          check: ParityCheckKind.wire,
          subject: 'the baseline recording',
          detail: "the baseline's tests sent no request, so the recordings prove nothing",
        },
      ]);
    },
    parityTestTimeoutMs,
  );

  it('raises a baseline whose Python package resolves outside its tree', async () => {
    const installed = join(root, 'site-packages');
    const request = createPythonRequest('installed');

    const failure: unknown = await createPythonService(new ScriptedPythonProcessRunner(installed))
      .check(request)
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(WireRecordingUnavailableException);
    expect(String(failure)).toContain(
      `The wire recording could not run python on the baseline SDK: the suite would import acme from outside the SDK tree: acme resolves to ${join(installed, 'acme', '__init__.py')}, outside `,
    );
  });

  it("reports a head whose Python package resolves outside its tree as check 1's finding", async () => {
    const request = createPythonRequest('installed-head');
    const runner = new ScriptedPythonProcessRunner(
      join(root, 'site-packages'),
      request.baselineDirectory,
    );

    expect(await createPythonService(runner).check(request)).toEqual([
      {
        check: ParityCheckKind.compiledTests,
        subject: "the new SDK's package",
        detail:
          "the baseline's tests cannot run against it: the suite would import acme from outside the SDK tree",
      },
    ]);
    expect(runner.requests.some(({ args }) => args.includes('pytest'))).toBe(false);
  });

  it(
    'reports exactly one wire difference for a head that sends another body behind the same surface',
    async () => {
      const repositoryPath = writeTree('changed-repository', goBaseline);
      commitRepository(repositoryPath, 'v1.0.0');
      const headDirectory = writeTree('changed-head', {
        ...goBaseline,
        'client.go': goClientChanged,
      });
      const service = new ParityRunnerService(createParityRunnerParts(createGoParts()));
      const request = createFixtureRequest('changed', repositoryPath, headDirectory);

      const result = await service.run(request);

      expect(result.checks).toEqual([
        { check: ParityCheckKind.compiledTests, status: ParityCheckStatus.failed, reason: null },
        { check: ParityCheckKind.surface, status: ParityCheckStatus.passed, reason: null },
        { check: ParityCheckKind.wire, status: ParityCheckStatus.failed, reason: null },
      ]);
      expect(result.differences).toEqual([
        {
          check: ParityCheckKind.compiledTests,
          subject: 'TestDelete',
          detail: 'the baseline test fails against the new SDK on the mock',
        },
        {
          check: ParityCheckKind.wire,
          subject: 'POST /v1/records',
          detail: 'the body is {} from the baseline SDK and [] from the new SDK',
        },
      ]);
      expect(result.failingOnBaseline).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    'writes byte-identical parity-result.json for two runs of a head that fails naming no test',
    async () => {
      const repositoryPath = writeTree('exiting-repository', goBaseline);
      commitRepository(repositoryPath, 'v1.0.0');
      const headDirectory = writeTree('exiting-head', {
        ...goBaseline,
        'client.go': goClientExiting,
      });
      const service = new ParityRunnerService(createParityRunnerParts(createGoParts()));
      const first = createFixtureRequest('exiting', repositoryPath, headDirectory);
      const second = { ...first, resultPath: join(root, 'exiting-again', 'parity-result.json') };

      const result = await service.run(first);
      await service.run(second);

      expect(result.differences[0]).toEqual({
        check: ParityCheckKind.compiledTests,
        subject: 'the baseline tests',
        detail: 'go exited 1 against the new SDK, naming no failing test',
      });
      expect(readFileSync(second.resultPath, 'utf8')).toBe(readFileSync(first.resultPath, 'utf8'));
    },
    parityTestTimeoutMs,
  );

  it(
    'lists a test failing on both SDKs as failingOnBaseline, not a difference',
    async () => {
      const failingFiles = { ...goBaseline, 'client_test.go': `${goTest}${goFailingTest}` };
      const repositoryPath = writeTree('failing-repository', failingFiles);
      commitRepository(repositoryPath, 'v1.0.0');
      const service = new ParityRunnerService(createParityRunnerParts(createGoParts()));
      const request = createFixtureRequest(
        'failing',
        repositoryPath,
        writeTree('failing-head', failingFiles),
      );

      const result = await service.run(request);

      expect(result.differences).toEqual([]);
      expect(result.failingOnBaseline).toEqual(['TestFailing']);
      expect(result.hasParity).toBe(true);
      expect(request.collector.list()).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    'runs two parity checks side by side without a port collision',
    async () => {
      const createRequest = (name: string): IParityCheckRequest => ({
        target: 'go',
        baselineDirectory: writeTree(`${name}-baseline`, goBaseline),
        headDirectory: writeTree(`${name}-head`, goBaseline),
        specPath: 'scripted.yml',
        idempotencyHeader: null,
        writerCheck: null,
        testToolchain: null,
      });
      const service = new ParityRunnerService(createParityRunnerParts(createGoParts()));

      const outcomes = await Promise.all([
        service.check(createRequest('side-a')),
        service.check(createRequest('side-b')),
      ]);

      expect(outcomes).toEqual([[], []]);
    },
    parityTestTimeoutMs,
  );
});
