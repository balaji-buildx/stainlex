import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { diagnosticCatalogue, DiagnosticCollector } from '@stainlex/diagnostics';
import { TypeScriptSurfaceReader } from '@stainlex/surface';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { paritySuites } from '../constants/parity-runner.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import { ParityCheckStatus } from '../enums/parity-check-status.enum.js';
import { WireRecordingUnavailableException } from '../exceptions/wire-recording-unavailable.exception.js';
import type { IParityResult } from '../interfaces/i-parity-result.js';
import { ParityRunnerService } from './parity-runner.service.js';
import {
  commitRepository,
  createParityRunnerParts,
  parityTestTimeoutMs,
  RunningNodeToolchain,
  writeFiles,
} from './parity-runner.spec-support.js';
import {
  LinkedTestToolchain,
  scriptedJestConfig,
  scriptedWriterCheck,
} from './parity-typescript.spec-support.js';
import { InheritingProcessRunner } from './wire-recording.spec-support.js';

/** A scripted TypeScript SDK's manifest: its entry is the source, as an unbuilt SDK's is read. */
const packageJson = '{ "name": "sdk", "types": "src/index.ts" }\n';

/**
 * A scripted client: `create` posts a body to `/records` on its base URL; `remove` posts `{}` to
 * `/records/remove`, then runs `afterRemove`.
 *
 * @param body - the body `create` sends.
 * @param afterRemove - what `remove` does once its request is answered.
 * @returns the client's source.
 */
const toClient = (body: string, afterRemove: string): string => `export class Client {
  constructor(private readonly baseURL: string) {}

  async create(): Promise<string> {
    const response = await fetch(this.baseURL + '/records', { method: 'POST', body: '${body}' });
    return response.text();
  }

  async remove(): Promise<string> {
    const response = await fetch(this.baseURL + '/records/remove', { method: 'POST', body: '{}' });
    ${afterRemove}
    return response.text();
  }
}
`;

/** The baseline's client. */
const baselineClient = toClient('{}', '');

/**
 * The baseline's tests, which read the mock's origin from `TEST_API_BASE_URL` as every pinned
 * TypeScript baseline does (hypeman-ts 22f83f9d `tests/api-resources/health.test.ts:7`).
 *
 * @param testFunction - `test`, or `test.skip` to skip both.
 * @returns the test file.
 */
const toClientTest = (testFunction: string): string => `import { Client } from 'sdk';

declare const process: { env: Record<string, string | undefined> };
declare const test: ((name: string, run: () => Promise<void>) => void) & {
  skip: (name: string, run: () => Promise<void>) => void;
};

const client = new Client(process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010');

${testFunction}('create', async () => {
  await client.create();
});

${testFunction}('remove', async () => {
  await client.remove();
});
`;

/**
 * A scripted SDK tree.
 *
 * @param client - its client.
 * @param overrides - files to add or replace.
 * @returns its files.
 */
const toTree = (
  client: string,
  overrides: Readonly<Record<string, string>> = {},
): Readonly<Record<string, string>> => ({
  'package.json': packageJson,
  'jest.config.js': scriptedJestConfig,
  'src/index.ts': client,
  'tests/client.test.ts': toClientTest('test'),
  ...overrides,
});

/**
 * A baseline test that reads a fixture beside it, as anthropic-sdk-typescript 0.85.0's tests read
 * `tests/lib/fixtures/*.txt`: it fails when the fixture is missing or differs.
 */
const fixtureTest = `declare function require(name: string): {
  readFileSync(path: string, encoding: string): string;
};
declare const __dirname: string;
declare const test: (name: string, run: () => void) => void;

const { readFileSync } = require('fs');

test('reads its fixture', () => {
  if (readFileSync(__dirname + '/fixtures/body.txt', 'utf8') !== '{}') {
    throw new Error('the fixture is missing or differs');
  }
});
`;

/**
 * A baseline test that skips `remove` when the SDK says it cannot remove, so a new SDK can make
 * it skip a test the baseline ran.
 */
const removableTest = `import { Client, removable } from 'sdk';

declare const process: { env: Record<string, string | undefined> };
declare const test: ((name: string, run: () => Promise<void>) => void) & {
  skip: (name: string, run: () => Promise<void>) => void;
};

const client = new Client(process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010');

test('create', async () => {
  await client.create();
});

(removable ? test : test.skip)('remove', async () => {
  await client.remove();
});
`;

describe('ParityRunnerService on a TypeScript jest suite', () => {
  let root = '';

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-parity-jest-spec-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Runs a fixture: a scripted baseline, tagged `v1.0.0`, against a new SDK, with each tree's
   * jest toolchain linked in.
   *
   * @param name - the fixture's name.
   * @param baselineFiles - the baseline's files.
   * @param headFiles - the new SDK's files (its own tests are replaced by the baseline's).
   * @returns the result.
   */
  const runFixture = async (
    name: string,
    baselineFiles: Readonly<Record<string, string>>,
    headFiles: Readonly<Record<string, string>>,
  ): Promise<IParityResult> => {
    const repositoryPath = join(root, `${name}-repository`);
    const headDirectory = join(root, `${name}-head`);
    mkdirSync(repositoryPath, { recursive: true });
    mkdirSync(headDirectory, { recursive: true });
    writeFiles(repositoryPath, baselineFiles);
    writeFiles(headDirectory, headFiles);
    commitRepository(repositoryPath, 'v1.0.0');
    const service = new ParityRunnerService(
      createParityRunnerParts({
        processRunner: new InheritingProcessRunner(),
        toolchain: new RunningNodeToolchain(),
        readers: [new TypeScriptSurfaceReader()],
        suites: paritySuites,
      }),
    );
    return service.run({
      fixture: name,
      target: 'typescript',
      repositoryPath,
      baselineRef: 'refs/tags/v1.0.0',
      headDirectory,
      specPath: 'scripted.yml',
      idempotencyHeader: null,
      writerCheck: scriptedWriterCheck,
      testToolchain: new LinkedTestToolchain(),
      resultPath: join(root, `${name}-result`, 'parity-result.json'),
      collector: new DiagnosticCollector(diagnosticCatalogue),
    });
  };

  it(
    'reports exactly one wire difference and one failing test for a head that differs behind the same surface',
    async () => {
      const headClient = toClient('[]', "throw new Error('the new SDK fails here');");

      const result = await runFixture('differing', toTree(baselineClient), toTree(headClient));

      expect(result.checks).toEqual([
        { check: ParityCheckKind.compiledTests, status: ParityCheckStatus.failed, reason: null },
        { check: ParityCheckKind.surface, status: ParityCheckStatus.passed, reason: null },
        { check: ParityCheckKind.wire, status: ParityCheckStatus.failed, reason: null },
      ]);
      expect(result.differences).toEqual([
        {
          check: ParityCheckKind.compiledTests,
          subject: 'tests/client.test.ts › remove',
          detail: 'the baseline test fails against the new SDK on the mock',
        },
        {
          check: ParityCheckKind.wire,
          subject: 'POST /records',
          detail: 'the body is {} from the baseline SDK and [] from the new SDK',
        },
      ]);
      expect(result.failingOnBaseline).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    "records check 3 as not run when jest's own counts show every baseline test skipped",
    async () => {
      const skipped = { 'tests/client.test.ts': toClientTest('test.skip') };

      const result = await runFixture(
        'skipped',
        toTree(baselineClient, skipped),
        toTree(baselineClient),
      );

      expect(result.checks).toEqual([
        { check: ParityCheckKind.compiledTests, status: ParityCheckStatus.passed, reason: null },
        { check: ParityCheckKind.surface, status: ParityCheckStatus.passed, reason: null },
        {
          check: ParityCheckKind.wire,
          status: ParityCheckStatus.notRun,
          reason: 'the baseline suite skipped every test (it exited 0 and sent no request)',
        },
      ]);
      expect(result.differences).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    'raises a baseline jest suite that cannot start instead of comparing an empty recording',
    async () => {
      const broken = { 'jest.config.js': "module.exports = { preset: 'no-such-preset' };\n" };

      const run = runFixture('broken', toTree(baselineClient, broken), toTree(baselineClient));

      await expect(run).rejects.toThrow(WireRecordingUnavailableException);
      await expect(run).rejects.toThrow(/jest on the baseline SDK.*no jest report/s);
    },
    parityTestTimeoutMs,
  );

  it(
    'raises a baseline test file that fails to run, such as one importing a package not installed',
    async () => {
      const missing = {
        'tests/missing.test.ts':
          "import 'a-package-nobody-installed';\n\ndeclare const test: (name: string, run: () => void) => void;\n\ntest('never', () => {});\n",
      };

      const run = runFixture('missing', toTree(baselineClient, missing), toTree(baselineClient));

      await expect(run).rejects.toThrow(/jest on the baseline SDK.*tests\/missing\.test\.ts/s);
    },
    parityTestTimeoutMs,
  );

  it(
    "runs the new SDK on the baseline's jest config and test fixtures, never its own",
    async () => {
      const baselineFiles = toTree(baselineClient, {
        'tests/fixture.test.ts': fixtureTest,
        'tests/fixtures/body.txt': '{}',
      });
      const headFiles = toTree(baselineClient, {
        'jest.config.js': "module.exports = { preset: 'a-head-only-preset' };\n",
        'tests/fixtures/body.txt': 'the head fixture',
      });

      const result = await runFixture('baseline-config', baselineFiles, headFiles);

      expect(result.checks).toEqual([
        { check: ParityCheckKind.compiledTests, status: ParityCheckStatus.passed, reason: null },
        { check: ParityCheckKind.surface, status: ParityCheckStatus.passed, reason: null },
        { check: ParityCheckKind.wire, status: ParityCheckStatus.passed, reason: null },
      ]);
      expect(result.differences).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    'reports a baseline test the new SDK skips, though its jest run exits 0',
    async () => {
      const removable = (value: boolean): string =>
        `${baselineClient}\nexport const removable: boolean = ${String(value)};\n`;
      const tests = { 'tests/client.test.ts': removableTest };

      const result = await runFixture(
        'skipped-on-head',
        toTree(removable(true), tests),
        toTree(removable(false), tests),
      );

      expect(result.checks[0]).toEqual({
        check: ParityCheckKind.compiledTests,
        status: ParityCheckStatus.failed,
        reason: null,
      });
      expect(
        result.differences.filter(({ check }) => check === ParityCheckKind.compiledTests),
      ).toEqual([
        {
          check: ParityCheckKind.compiledTests,
          subject: 'tests/client.test.ts',
          detail: 'the new SDK skips 1 of its tests where the baseline skips 0',
        },
      ]);
    },
    parityTestTimeoutMs,
  );
});
