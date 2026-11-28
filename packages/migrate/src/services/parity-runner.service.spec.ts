import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { diagnosticCatalogue, DiagnosticCollector } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { GoSurfaceReader, pythonBaselineCheckCommands } from '@stainlex/surface';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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
  MissingXdistProcessRunner,
  offlineGoSuite,
  parityTestTimeoutMs,
  writeFiles,
} from './parity-runner.spec-support.js';
import { findFreePort } from './recording-proxy-exchange.spec-support.js';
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

/** The baseline SDK, R0. */
const goBaseline: Readonly<Record<string, string>> = {
  'go.mod': goModule,
  'client.go': goClient,
  'client_test.go': goTest,
};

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

  /** The runner's parts on the developer's Go, with free ports. */
  const createGoParts = async (): Promise<IParitySpecParts> => {
    const processRunner = new InheritingProcessRunner();
    const toolchain = new InstalledWireToolchain(null);
    return {
      processRunner,
      toolchain,
      readers: [new GoSurfaceReader(toolchain, processRunner)],
      suites: [offlineGoSuite],
      mockPort: await findFreePort(),
      proxyPort: await findFreePort(),
    };
  };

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
    resultPath: join(root, `${name}-result`, 'parity-result.json'),
    collector: new DiagnosticCollector(diagnosticCatalogue),
  });

  it(
    'raises one PublicSurfaceChanged and a check 1 failure for a removed method',
    async () => {
      const repositoryPath = writeTree('removed-repository', goBaseline);
      commitRepository(repositoryPath, 'v1.0.0');
      const headDirectory = writeTree('removed-head', {
        'go.mod': goModule,
        'client.go': goClientHead,
        'client_test.go': goTestHead,
      });
      const service = new ParityRunnerService(createParityRunnerParts(await createGoParts()));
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
    const service = new ParityRunnerService(createParityRunnerParts(await createGoParts()));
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
        createParityRunnerParts(await createGoParts()),
      );
      const request: IParityCheckRequest = {
        target: 'go',
        baselineDirectory: writeTree('adopt-baseline', goBaseline),
        headDirectory: writeTree('adopt-head', goBaseline),
        specPath: 'scripted.yml',
        idempotencyHeader: null,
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

  it(
    'raises a baseline suite that fails at start-up instead of comparing an empty recording',
    async () => {
      const goParts = await createGoParts();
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
      };
      const pythonFiles = {
        'tests/__init__.py': '',
        'tests/test_wire.py': 'def test_x():\n    pass\n',
      };
      const pythonRequest: IParityCheckRequest = {
        target: 'python',
        baselineDirectory: writeTree('xdist-baseline', pythonFiles),
        headDirectory: writeTree('xdist-head', pythonFiles),
        specPath: 'scripted.yml',
        idempotencyHeader: null,
      };
      const pythonService = new ParityRunnerService(
        createParityRunnerParts({
          processRunner: new MissingXdistProcessRunner(),
          toolchain: new BareNameToolchain(),
          readers: [new EmptyPythonSurfaceReader()],
          suites: [
            {
              target: 'python',
              testRunner: ParityTestRunner.pytest,
              checkCommands: pythonBaselineCheckCommands,
              wireCommands: pythonWireCommands,
              environment: {},
            },
          ],
          mockPort: await findFreePort(),
          proxyPort: await findFreePort(),
        }),
      );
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
      await expect(pythonService.check(pythonRequest)).rejects.toThrow(
        'The wire recording could not run pytest on the baseline SDK: it exited 4 (usage error): ERROR: usage: python -m pytest [options] [file_or_dir] [file_or_dir] [...] python -m pytest: error: unrecognized arguments: -n.',
      );
      expect(
        await new ParityRunnerService(createParityRunnerParts(await createGoParts())).check({
          ...goRequest,
          baselineDirectory: writeTree('skipped-baseline', skippedFiles),
          headDirectory: writeTree('skipped-head', skippedFiles),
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
});
