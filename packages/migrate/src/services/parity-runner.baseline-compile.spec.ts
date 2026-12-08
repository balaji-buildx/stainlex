import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { diagnosticCatalogue, DiagnosticCollector } from '@stainlex/diagnostics';
import { GoSurfaceReader } from '@stainlex/surface';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import { ParityCheckStatus } from '../enums/parity-check-status.enum.js';
import type { IParityFixtureRequest } from '../interfaces/i-parity-fixture-request.js';
import { ParityRunnerService } from './parity-runner.service.js';
import {
  commitRepository,
  createParityRunnerParts,
  offlineGoSuite,
  parityTestTimeoutMs,
  writeFiles,
} from './parity-runner.spec-support.js';
import { InheritingProcessRunner, InstalledWireToolchain } from './wire-recording.spec-support.js';

/** A scripted Go SDK: one method, sent with the stdlib client. */
const goSdk: Readonly<Record<string, string>> = {
  'go.mod': 'module example.com/sdk\n\ngo 1.22\n',
  'client.go': `package sdk

import (
	"net/http"
	"strings"
)

// Client sends requests to BaseURL.
type Client struct{ BaseURL string }

// Create creates a record.
func (c *Client) Create() error {
	res, err := http.Post(c.BaseURL+"/v1/records", "application/json", strings.NewReader("{}"))
	if err != nil {
		return err
	}
	return res.Body.Close()
}
`,
  'client_test.go': `package sdk

import (
	"os"
	"testing"
)

func TestCreate(t *testing.T) {
	if err := (&Client{BaseURL: os.Getenv("TEST_API_BASE_URL")}).Create(); err != nil {
		t.Fatal(err)
	}
}
`,
};

/** A test file that compiles but fails `go vet`: two fields with one json tag. */
const vetFailingTest = `package sdk

type duplicateTags struct {
	First  string \`json:"name"\`
	Second string \`json:"name"\`
}
`;

/** A test that fails `go vet`'s printf check only while `Version` is a string. */
const printfTest = `package sdk

import (
	"fmt"
	"testing"
)

func TestVersion(t *testing.T) { _ = fmt.Sprintf("%d", Version) }
`;

describe('ParityRunnerService, a baseline test that fails its own compile step (M7 parity round 3)', () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-parity-own-compile-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Runs one fixture: the baseline files committed and tagged, the head files in another tree.
   *
   * @param name - names the fixture and its trees.
   * @param baselineFiles - the baseline's files.
   * @param headFiles - the new SDK's files.
   * @returns the fixture's parity result.
   */
  const runFixture = (
    name: string,
    baselineFiles: Readonly<Record<string, string>>,
    headFiles: Readonly<Record<string, string>>,
  ): ReturnType<ParityRunnerService['run']> => {
    const write = (tree: string, files: Readonly<Record<string, string>>): string => {
      const directory = join(root, `${name}-${tree}`);
      mkdirSync(directory);
      writeFiles(directory, files);
      return directory;
    };
    const repositoryPath = write('repository', baselineFiles);
    commitRepository(repositoryPath, 'v1.0.0');
    const request: IParityFixtureRequest = {
      fixture: name,
      target: 'go',
      repositoryPath,
      baselineRef: 'refs/tags/v1.0.0',
      headDirectory: write('head', headFiles),
      specPath: 'scripted.yml',
      idempotencyHeader: null,
      writerCheck: null,
      testToolchain: null,
      resultPath: join(root, `${name}-result`, 'parity-result.json'),
      collector: new DiagnosticCollector(diagnosticCatalogue),
    };
    const processRunner = new InheritingProcessRunner();
    const toolchain = new InstalledWireToolchain(null);
    return new ParityRunnerService(
      createParityRunnerParts({
        processRunner,
        toolchain,
        readers: [new GoSurfaceReader(toolchain, processRunner)],
        suites: [offlineGoSuite],
      }),
    ).run(request);
  };

  it(
    'GO1: is no regression when the baseline test fails go vet against the baseline too, and lists the file as failingOnBaseline',
    async () => {
      const files = { ...goSdk, 'vet_test.go': vetFailingTest };

      const result = await runFixture('own', files, files);

      expect(result.differences).toEqual([]);
      expect(result.failingOnBaseline).toEqual(['vet_test.go']);
      expect(result.checks[0]).toEqual({
        check: ParityCheckKind.compiledTests,
        status: ParityCheckStatus.passed,
        reason: null,
      });
      expect(result.hasParity).toBe(true);
    },
    parityTestTimeoutMs,
  );

  it(
    'GO1: still reports a baseline test that fails go vet against the new SDK only',
    async () => {
      const withVersion = (version: string): Readonly<Record<string, string>> => ({
        ...goSdk,
        'client.go': `${goSdk['client.go'] ?? ''}
var Version = ${version}
`,
        'printf_test.go': printfTest,
        'vet_test.go': vetFailingTest,
      });

      const result = await runFixture('head-only', withVersion('1'), withVersion('"1"'));

      expect(result.failingOnBaseline).toEqual(['vet_test.go']);
      expect(
        result.differences
          .filter(({ check }) => check === ParityCheckKind.compiledTests)
          .map(({ subject }) => subject),
      ).toEqual(['printf_test.go']);
    },
    parityTestTimeoutMs,
  );
});
