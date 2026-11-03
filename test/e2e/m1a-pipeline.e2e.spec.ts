import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IChildProcessOutcome } from '@stainlex/core';
import { Ajv } from 'ajv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  compileBuiltSdk,
  copyFixture,
  hashTree,
  listFiles,
  repositoryRoot,
  resolveSuiteScratchRoot,
  runCli,
  runGeneratedTests,
  testTimeoutMs,
} from './e2e-support.js';
import type { IJsonReport } from '../../apps/cli/src/interfaces/i-json-report.js';
import { cliResultSchema } from '../../apps/cli/src/schemas/cli-result.schema.js';
import { DiagnosticSeverity } from '../../packages/diagnostics/src/index.js';

/**
 * The M1a pipeline, end to end (model plan task 24, design §3C): on the acme M1 fixture, `lint`
 * and `build` agree on every finding, every finding is located, and both configs build an SDK whose
 * own tests pass.
 *
 * The fixture's `stainless.yml` binds two methods whose shapes TypeScript could not write until
 * M1b task 37: two path parameters, and a path, a query and a body parameter together. That was
 * the last end-to-end refusal, so `stainless.yml` now builds and `stainless.buildable.yml` equals
 * it (task 48 removes the duplicate). Properties beside `additionalProperties` are written, as an
 * index signature (task 30). Its union response, `payment_sources.retrieve`, is written.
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

/** One CLI run: how it ended and its result, validated against the published result schema. */
interface ICliRun {
  outcome: IChildProcessOutcome;
  result: IJsonReport;
}

const ajv = new Ajv({ allErrors: true });
const validateCliResult = ajv.compile(cliResultSchema);

/**
 * Runs the CLI with `--format json` and validates its result against `cliResultSchema`, the schema
 * `stainlex schema --result` prints (F42 acceptance 5).
 *
 * @param cwd - where it runs.
 * @param args - the command line after `stainlex`, without `--format`.
 * @returns how it ended and its result.
 */
async function runJson(cwd: string, args: readonly string[]): Promise<ICliRun> {
  const outcome = await runCli(cwd, [...args, '--format', 'json']);
  const parsed: unknown = JSON.parse(outcome.stdout);
  if (!validateCliResult(parsed)) {
    throw new Error(
      `the result does not fit the result schema: ${ajv.errorsText(validateCliResult.errors)}`,
    );
  }
  return { outcome, result: parsed };
}

/**
 * Drops the findings only a build's check commands raise.
 *
 * @param result - a `build` result.
 * @returns its other findings, in order.
 */
function withoutCheckCommandFindings(result: IJsonReport): IJsonReport['diagnostics'] {
  return result.diagnostics.filter(({ code }) => !checkCommandCodes.includes(code));
}

/**
 * The endpoints both configs leave unbound, each an `Endpoint/NotConfigured` Note: `get
 * /internal/health`, which the fixture leaves unbound on purpose, as the M0 fixture does.
 */
const unboundPointers = ['/paths/~1internal~1health/get'];

/** The lines `stainless.buildable.yml` leaves out of `stainless.yml`: none since task 37. */
const buildableOmittedLines: string[] = [];

/** Reads a config's lines without its comments, which differ between the two on purpose. */
function readConfigLines(fileName: string): string[] {
  return readFileSync(join(fixtureDirectory, fileName), 'utf8')
    .split('\n')
    .filter((line) => !line.startsWith('#'));
}

describe('the acme M1 buildable config (triage #15)', () => {
  it('is stainless.yml, comments aside, so the two cannot drift', () => {
    const buildableLines = readConfigLines(buildableConfigPath);
    const omittedLines: string[] = [];
    let matched = 0;
    for (const line of readConfigLines('stainless.yml')) {
      if (line === buildableLines[matched]) {
        matched += 1;
      } else {
        omittedLines.push(line);
      }
    }

    expect(matched).toBe(buildableLines.length);
    expect(omittedLines).toEqual(buildableOmittedLines);
  });
});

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

  it('the check-command exclusion drops only the check-command codes, and hides nothing in these runs', () => {
    const [anyFinding] = mainLint.result.diagnostics;
    if (anyFinding === undefined) {
      throw new Error('the main lint reported nothing to compare');
    }
    const withCheckFailures: IJsonReport = {
      ...mainBuild.result,
      diagnostics: [
        ...mainBuild.result.diagnostics,
        ...checkCommandCodes.map((code) => ({ ...anyFinding, code })),
      ],
    };

    expect(withoutCheckCommandFindings(withCheckFailures)).toEqual(mainBuild.result.diagnostics);
    // Neither build ran a failing check command, so the exclusion removed nothing above.
    expect(withoutCheckCommandFindings(mainBuild.result)).toEqual(mainBuild.result.diagnostics);
    expect(withoutCheckCommandFindings(buildableBuild.result)).toEqual(
      buildableBuild.result.diagnostics,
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

  it('the main config builds too: no finding above a note, and the build writes the SDK', () => {
    const { outcome, result } = mainBuild;
    const failures = result.diagnostics.filter(
      ({ severity }) => severity !== DiagnosticSeverity.note,
    );

    expect(failures).toEqual([]);
    expect(outcome.exitCode).toBe(0);
    expect(mainLint.outcome.exitCode).toBe(0);
    expect(result).toMatchObject({
      isFailing: false,
      writtenTargets: [{ target: 'typescript', outputPath: outputRelativePath }],
      failedTargets: [],
      error: null,
    });
    expect(
      result.diagnostics.map(({ code, location }) => ({
        code,
        jsonPointer: location.spec?.jsonPointer,
      })),
    ).toEqual(
      unboundPointers.map((jsonPointer) => ({ code: 'Endpoint/NotConfigured', jsonPointer })),
    );
    expect(existsSync(join(mainDirectory, outputRelativePath))).toBe(true);
  });

  it(
    'the buildable config builds, compiles under both consumer flag sets, and its generated tests pass against Prism',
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
      expect(
        result.diagnostics.map(({ code, severity, location }) => ({
          code,
          severity,
          jsonPointer: location.spec?.jsonPointer,
        })),
      ).toEqual(
        unboundPointers.map((jsonPointer) => ({
          code: 'Endpoint/NotConfigured',
          severity: 'note',
          jsonPointer,
        })),
      );
      // accounts.list is a plain list whose body is the item array, so the one scheme pages it (F13).
      expect(readFileSync(join(outputPath, 'src/pagination.ts'), 'utf8')).toContain(
        'export class SinglePage<Item> extends AbstractPage<Item>',
      );
      expect(
        readFileSync(join(outputPath, 'src/resources/accounts/accounts.ts'), 'utf8'),
      ).toContain('PagePromise<SinglePage<Account>, Account>');
      // Parameters from several places (task 37): the path field, the query and the body are split.
      expect(readFileSync(join(outputPath, 'src/resources/accounts/cards.ts'), 'utf8')).toContain(
        'const { account_id: accountID } = params;',
      );
      expect(readFileSync(join(outputPath, 'src/resources/cards.ts'), 'utf8')).toContain(
        'const { notify, ...body } = params;',
      );
      const scratchDirectory = join(buildableDirectory, 'consumer-check');
      mkdirSync(scratchDirectory, { recursive: true });
      expect(compileBuiltSdk(outputPath, scratchDirectory, 'acme')).toEqual({
        status: 0,
        output: '',
      });
      const { run, report } = await runGeneratedTests(
        outputPath,
        join(buildableDirectory, 'jest-result.json'),
      );
      expect(run.exitCode).toBe(0);
      expect(report).toMatchObject({
        success: true,
        numTotalTests: 18,
        numPassedTests: 18,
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
      expect(
        result.diagnostics.filter(({ code }) => code === 'Migration/HostedServiceKey'),
      ).toMatchObject([
        {
          severity: 'note',
          location: { config: { file: '.stainless/workspace.json', keyPath: 'project' } },
        },
      ]);
      expect(
        result.diagnostics.filter(({ code }) => code !== 'Endpoint/NotConfigured'),
      ).toHaveLength(1);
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
