import type { IDiffOutcome, IPreviewOutcome, IPreviewRequest, IStainlexCore } from '@stainlex/core';
import { DiagnosticSeverity, FailOnThreshold, type IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { ExitCode } from '../enums/exit-code.enum.js';
import type { IPreviewJsonReport } from '../interfaces/i-preview-json-report.js';
import { CliProgramService } from './cli-program.service.js';
import {
  CapturingReporter,
  FakeHostProcess,
  uncalledWorkspaceWatchAndConformanceMethods,
} from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

/** A Warning at one place in the spec. */
const introducedWarning: IDiagnostic = {
  code: 'Schema/MissingDescription',
  severity: DiagnosticSeverity.warning,
  message: 'The schema has no description.',
  location: {
    spec: { file: 'openapi.yml', line: 3, column: 5, jsonPointer: '/components/schemas/A' },
    config: null,
    surface: null,
  },
  target: null,
  fix: null,
};

/**
 * A preview outcome.
 *
 * @param isFailing - the verdict.
 * @param introduced - the findings the working tree introduced.
 */
function toOutcome(isFailing: boolean, introduced: readonly IDiagnostic[]): IPreviewOutcome {
  const diff: IDiffOutcome = {
    base: 'abc1234',
    head: null,
    targets: [],
    modelDiff: { addedMethods: [], removedMethods: [], changedMethods: [], changedDefaults: [] },
    baselines: [],
    diagnostics: [],
    acknowledged: [],
    isFailing: false,
    baseBuildDiagnostics: [],
    headBuildDiagnostics: introduced,
  };
  return { diff, delta: { introduced, fixed: [] }, isFailing };
}

/** What the fake pipeline records and does for one run. */
interface IFakeRun {
  exitCode: ExitCode;
  reporter: CapturingReporter;
  requests: IPreviewRequest[];
}

/** Fails a spec loudly when a command calls a pipeline method the spec did not expect. */
function notExpected(): never {
  throw new Error('This spec does not expect this pipeline method to be called.');
}

/**
 * Runs the CLI over a fake pipeline whose `preview` gives an outcome and whose `watchPreview`
 * reports each outcome in turn, then returns once the run's interrupt signal is aborted.
 *
 * @param args - the arguments after `stainlex`.
 * @param outcomes - what each preview run finds.
 */
async function runCli(
  args: readonly string[],
  outcomes: readonly IPreviewOutcome[],
): Promise<IFakeRun> {
  const requests: IPreviewRequest[] = [];
  const stainlexCore: IStainlexCore = {
    version: '9.9.9',
    configSchema: {},
    build: notExpected,
    lint: notExpected,
    transformSpec: notExpected,
    stop: () => Promise.resolve(),
    kill: () => undefined,
    ...uncalledWorkspaceWatchAndConformanceMethods,
    preview: (request) => {
      requests.push(request);
      return Promise.resolve(outcomes[0] ?? notExpected());
    },
    watchPreview: (request, onOutcome, _onFault, _signal) => {
      requests.push(request);
      outcomes.forEach(onOutcome);
      return Promise.resolve();
    },
  };
  const reporter = new CapturingReporter();
  const exitCode = await new CliProgramService(
    () => stainlexCore,
    reporter,
    new ExitCodeService(),
    new FakeHostProcess(),
  ).run(['node', 'stainlex', ...args], '/work');
  return { exitCode, reporter, requests };
}

describe('stainlex preview', () => {
  it('is a working command, not a later-phase stub, and passes the base and the global flags on', async () => {
    const { exitCode, reporter, requests } = await runCli(
      ['--spec', 'a.yml', '--fail-on', 'warning', 'preview', '--base', 'v1'],
      [toOutcome(false, [])],
    );

    expect(reporter.stderr).not.toContain('lands in phase');
    expect(exitCode).toBe(ExitCode.success);
    expect(requests).toMatchObject([
      {
        startDirectory: '/work',
        specOverrides: ['a.yml'],
        failOn: FailOnThreshold.warning,
        base: 'v1',
      },
    ]);
  });

  it('asks for the merge base when no --base is given', async () => {
    const { requests } = await runCli(['preview'], [toOutcome(false, [])]);

    expect(requests[0]?.base).toBeNull();
  });

  it('prints the base, the delta and the diff, and exits 1 when an introduced finding fails it', async () => {
    const { exitCode, reporter } = await runCli(
      ['preview', '--fail-on', 'warning'],
      [toOutcome(true, [introducedWarning])],
    );

    expect(exitCode).toBe(ExitCode.failed);
    expect(reporter.stdout).toContain('Previewing the working tree against abc1234.');
    expect(reporter.stdout).toContain('Diagnostics introduced (1):');
    expect(reporter.stdout).toContain('Schema/MissingDescription');
    expect(reporter.stdout).toContain('Diagnostics fixed (0):');
    expect(reporter.stdout).toContain('the run failed.');
  });

  it('prints one JSON document with the delta and the diff under --format json', async () => {
    const { reporter } = await runCli(
      ['preview', '--format', 'json'],
      [toOutcome(false, [introducedWarning])],
    );
    const report = JSON.parse(reporter.stdout) as IPreviewJsonReport;

    expect(Object.keys(report)).toEqual([
      'schemaVersion',
      'isFailing',
      'base',
      'diagnostics',
      'breaking',
    ]);
    expect(report.diagnostics).toMatchObject({
      introduced: [{ code: 'Schema/MissingDescription' }],
    });
  });

  it('--watch reports every run, one JSON line each under --format jsonl', async () => {
    const { exitCode, reporter, requests } = await runCli(
      ['preview', '--watch', '--format', 'jsonl'],
      [toOutcome(false, []), toOutcome(true, [introducedWarning])],
    );
    const lines = reporter.stdout.trimEnd().split('\n');

    expect(exitCode).toBe(ExitCode.success);
    expect(requests).toHaveLength(1);
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => (JSON.parse(line) as { isFailing: boolean }).isFailing)).toEqual([
      false,
      true,
    ]);
  });

  it('--watch cannot print --format json: one document cannot hold several runs', async () => {
    const { exitCode, reporter } = await runCli(['preview', '--watch', '--format', 'json'], []);

    expect(exitCode).toBe(ExitCode.usage);
    expect(reporter.stderr).toContain('preview --watch cannot print --format json');
  });

  it('--format jsonl without --watch is a usage error', async () => {
    const { exitCode, reporter } = await runCli(['preview', '--format', 'jsonl'], []);

    expect(exitCode).toBe(ExitCode.usage);
    expect(reporter.stderr).toContain(
      '--format jsonl is for lint --watch, preview --watch and monitor daemon only',
    );
  });
});
