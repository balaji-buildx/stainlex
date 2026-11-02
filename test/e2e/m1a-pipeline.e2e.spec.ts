import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IChildProcessOutcome, IWrittenTarget } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  copyFixture,
  hashTree,
  listFiles,
  repositoryRoot,
  resolveSuiteScratchRoot,
  runCli,
  runGeneratedTests,
  testTimeoutMs,
} from './e2e-support.js';

/**
 * The M1a pipeline, end to end (model plan task 24, design §3C): on the acme M1 fixture, `lint`
 * and `build` agree on every finding, every finding is located, a build the TypeScript writer
 * cannot write yet fails only with `Unsupported/NotYetWritten` naming its M1b owner, and a config
 * over the same spec that avoids those shapes builds an SDK whose own tests pass.
 *
 * The fixture's `stainless.yml` binds three methods with four shapes TypeScript cannot write yet: two
 * path parameters, query and body together, properties beside `additionalProperties`, and a union
 * response.
 * `stainless.buildable.yml` is the same config without them, so those endpoints are only
 * `Endpoint/NotConfigured` Notes.
 *
 * Each scenario copies the fixture into `test/e2e/.tmp/m1a/<scenario>`. How the CLI and the
 * toolchain run is in `e2e-support.ts`.
 */

const fixtureDirectory = join(repositoryRoot, 'test/fixtures/acme/m1');
const scratchRoot = resolveSuiteScratchRoot('m1a');
const outputRelativePath = 'out/typescript';
const buildableConfigPath = 'stainless.buildable.yml';

/** The codes only `build` can raise: its target's check commands, which `lint` never runs. */
const checkCommandCodes = ['LinterCommandError', 'TestCommandError'];

/** Where a reported finding sits in the spec. */
interface IReportedSpecLocation {
  file: string;
  jsonPointer: string;
}

/** Where a reported finding sits in the config. */
interface IReportedConfigLocation {
  file: string;
  keyPath: string;
}

/** A reported finding's location: the spec, the config or both. */
interface IReportedLocation {
  spec: IReportedSpecLocation | null;
  config: IReportedConfigLocation | null;
}

/** One finding as `--format json` prints it (F4's JSON shape). */
interface IReportedDiagnostic {
  code: string;
  severity: string;
  message: string;
  location: IReportedLocation;
  target: string | null;
}

/** The deliberate failure that ended a run. */
interface IReportedError {
  code: string;
  message: string;
  exitCode: number;
}

/** The `--format json` result of one `lint` or `build` (F42's result schema v1). */
interface ICliResult {
  isFailing: boolean;
  diagnostics: IReportedDiagnostic[];
  writtenTargets: IWrittenTarget[];
  failedTargets: string[];
  error: IReportedError | null;
}

/** One CLI run: how it ended and its parsed result. */
interface ICliRun {
  outcome: IChildProcessOutcome;
  result: ICliResult;
}

/**
 * Runs the CLI with `--format json` and parses its result.
 *
 * @param cwd - where it runs.
 * @param args - the command line after `stainlex`, without `--format`.
 * @returns how it ended and its result.
 */
async function runJson(cwd: string, args: readonly string[]): Promise<ICliRun> {
  const outcome = await runCli(cwd, [...args, '--format', 'json']);
  return { outcome, result: JSON.parse(outcome.stdout) as ICliResult };
}

/**
 * Drops the findings only a build's check commands raise.
 *
 * @param result - a `build` result.
 * @returns its other findings, in order.
 */
function withoutCheckCommandFindings(result: ICliResult): IReportedDiagnostic[] {
  return result.diagnostics.filter(({ code }) => !checkCommandCodes.includes(code));
}

describe('M1a pipeline: lint and build on the acme M1 fixture', () => {
  let mainDirectory = '';
  let buildableDirectory = '';
  let mainLint: ICliRun;
  let mainBuild: ICliRun;
  let buildableLint: ICliRun;
  let buildableBuild: ICliRun;

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    mainDirectory = copyFixture(fixtureDirectory, join(scratchRoot, 'main'));
    buildableDirectory = copyFixture(fixtureDirectory, join(scratchRoot, 'buildable'));
    const buildableArgs = ['--config', buildableConfigPath];
    [mainLint, mainBuild, buildableLint, buildableBuild] = await Promise.all([
      runJson(mainDirectory, ['lint']),
      runJson(mainDirectory, ['build']),
      runJson(buildableDirectory, ['lint', ...buildableArgs]),
      runJson(buildableDirectory, ['build', ...buildableArgs]),
    ]);
  }, testTimeoutMs);

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it('lint and build --format json report the same diagnostics, check-command codes aside', () => {
    expect(withoutCheckCommandFindings(mainBuild.result)).toEqual(mainLint.result.diagnostics);
    expect(withoutCheckCommandFindings(buildableBuild.result)).toEqual(
      buildableLint.result.diagnostics,
    );
  });

  it('every diagnostic is located in the spec or the config', () => {
    const reports = [mainLint, mainBuild, buildableLint, buildableBuild];
    const diagnostics = reports.flatMap(({ result }) => result.diagnostics);

    expect(diagnostics.length).toBeGreaterThan(0);
    expect(
      diagnostics.filter(({ location }) => location.spec === null && location.config === null),
    ).toEqual([]);
  });

  it('build fails only with Unsupported/NotYetWritten, each naming an M1b owner, and writes nothing', () => {
    const { outcome, result } = mainBuild;
    const failures = result.diagnostics.filter(({ severity }) => severity !== 'note');

    expect(outcome.exitCode).toBe(1);
    expect(mainLint.outcome.exitCode).toBe(1);
    expect(result).toMatchObject({
      isFailing: true,
      writtenTargets: [],
      failedTargets: ['typescript'],
      error: null,
    });
    expect(failures.map(({ location }) => location.spec?.jsonPointer)).toEqual([
      '/paths/~1accounts~1{account_id}~1cards~1{card_id}/get',
      '/paths/~1cards~1{card_id}~1freeze/post',
      '/paths/~1cards~1{card_id}~1freeze/post/requestBody/content/application~1json/schema/properties/metadata',
      '/paths/~1payment_sources~1{source_id}/get',
    ]);
    for (const failure of failures) {
      expect(failure).toMatchObject({
        code: 'Unsupported/NotYetWritten',
        severity: 'error',
        target: 'typescript',
      });
      expect(failure.message).toMatch(/\(M1b\)/);
    }
    expect(existsSync(join(mainDirectory, outputRelativePath))).toBe(false);
  });

  it(
    'the buildable config builds, and its generated tests pass against Prism',
    async () => {
      const { outcome, result } = buildableBuild;
      const outputPath = join(buildableDirectory, outputRelativePath);

      expect(outcome.stderr).toBe('');
      expect(outcome.exitCode).toBe(0);
      expect(result).toMatchObject({
        isFailing: false,
        writtenTargets: [
          {
            target: 'typescript',
            outputPath: outputRelativePath,
            fileCount: listFiles(outputPath).length,
          },
        ],
        failedTargets: [],
        error: null,
      });
      expect(result.diagnostics.map(({ severity }) => severity)).toEqual([
        'note',
        'note',
        'note',
        'note',
      ]);
      const { run, report } = await runGeneratedTests(
        outputPath,
        join(buildableDirectory, 'jest-result.json'),
      );
      expect(run.exitCode).toBe(0);
      expect(report).toMatchObject({
        success: true,
        numTotalTests: 12,
        numPassedTests: 12,
        numFailedTests: 0,
      });
    },
    testTimeoutMs,
  );

  it(
    'f42-acceptance-4: two builds are byte-identical',
    async () => {
      const outputPath = join(buildableDirectory, outputRelativePath);
      const firstHash = hashTree(outputPath);

      const secondBuild = await runJson(buildableDirectory, [
        'build',
        '--config',
        buildableConfigPath,
      ]);

      expect(secondBuild.outcome.exitCode).toBe(0);
      expect(hashTree(outputPath)).toBe(firstHash);
    },
    testTimeoutMs,
  );

  it(
    'f42-acceptance-2: project: acme gives one note and writes each output_path',
    async () => {
      const directory = copyFixture(fixtureDirectory, join(scratchRoot, 'project'));
      const workspace = {
        project: 'acme',
        openapi_spec: '../openapi/models.yaml',
        stainless_config: `../${buildableConfigPath}`,
        targets: { typescript: { output_path: '../sdks/acme-typescript' } },
      };
      writeFileSync(
        join(directory, '.stainless/workspace.json'),
        `${JSON.stringify(workspace, null, 2)}\n`,
      );

      const { outcome, result } = await runJson(directory, ['build']);

      expect(outcome.exitCode).toBe(0);
      expect(result.diagnostics.filter(({ message }) => message.includes('project'))).toMatchObject(
        [
          {
            code: 'Migration/HostedServiceKey',
            severity: 'note',
            location: { config: { file: '.stainless/workspace.json', keyPath: 'project' } },
          },
        ],
      );
      expect(result.writtenTargets).toMatchObject([
        { target: 'typescript', outputPath: 'sdks/acme-typescript' },
      ]);
      expect(existsSync(join(directory, 'sdks/acme-typescript/src/index.ts'))).toBe(true);
      expect(existsSync(join(directory, outputRelativePath))).toBe(false);
      expect(readFileSync(join(directory, 'sdks/acme-typescript/package.json'), 'utf8')).toContain(
        '"name": "acme"',
      );
    },
    testTimeoutMs,
  );
});
