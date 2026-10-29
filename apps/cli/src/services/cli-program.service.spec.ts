import type { IBuildOutcome, IBuildRequest, IStainlexCore } from '@stainlex/core';
import {
  createDiagnosticsModule,
  DiagnosticSeverity,
  FailOnThreshold,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import { ExitCodeService } from './exit-code.service.js';

/** A reporter that keeps what it would print, so a spec can read it. */
class CapturingReporter extends DiagnosticsReporterService {
  stdout = '';

  stderr = '';

  constructor() {
    super(createDiagnosticsModule().diagnosticJsonService);
  }

  override writeOut(text: string): void {
    this.stdout += text;
  }

  override writeErr(text: string): void {
    this.stderr += text;
  }
}

/** One CLI run: its exit code, what it printed, and what the pipeline was asked. */
interface ICliRunResult {
  exitCode: ExitCode;
  reporter: CapturingReporter;
  requests: IBuildRequest[];
}

const passingOutcome: IBuildOutcome = { diagnostics: [], writtenTargets: [], isFailing: false };

/**
 * Runs one command line against a fake pipeline.
 *
 * @param args - the arguments after `stainlex`.
 * @param runPipeline - what both `build` and `lint` do.
 * @returns the exit code, what was printed and the requests the pipeline received.
 */
async function runCli(
  args: readonly string[],
  runPipeline: (request: IBuildRequest) => Promise<IBuildOutcome> = () =>
    Promise.resolve(passingOutcome),
): Promise<ICliRunResult> {
  const requests: IBuildRequest[] = [];
  const recordAndRun = (request: IBuildRequest): Promise<IBuildOutcome> => {
    requests.push(request);
    return runPipeline(request);
  };
  const stainlexCore: IStainlexCore = { version: '9.9.9', build: recordAndRun, lint: recordAndRun };
  const reporter = new CapturingReporter();
  const exitCode = await new CliProgramService(stainlexCore, reporter, new ExitCodeService()).run(
    ['node', 'stainlex', ...args],
    '/work',
  );
  return { exitCode, reporter, requests };
}

describe('CliProgramService', () => {
  it('passes the global flags, before or after the command, to the pipeline', async () => {
    const { exitCode, requests } = await runCli([
      '--spec',
      'a.yml',
      'build',
      '--config',
      'c.yml',
      '--fail-on',
      'warning',
    ]);

    expect(exitCode).toBe(ExitCode.success);
    expect(requests).toEqual([
      {
        startDirectory: '/work',
        configOverride: 'c.yml',
        specOverrides: ['a.yml'],
        failOn: FailOnThreshold.warning,
      },
    ]);
  });

  it('exits 1 when the outcome is failing, and prints the diagnostics as JSON', async () => {
    const failingOutcome: IBuildOutcome = {
      diagnostics: [
        {
          code: 'Config/SchemaViolation',
          severity: DiagnosticSeverity.error,
          message: 'bad',
          location: { spec: null, config: null },
          target: null,
          fix: null,
        },
      ],
      writtenTargets: [],
      isFailing: true,
    };

    const { exitCode, reporter } = await runCli(['lint', '--format', 'json'], () =>
      Promise.resolve(failingOutcome),
    );

    expect(exitCode).toBe(ExitCode.failed);
    expect(reporter.stdout).toContain('"code": "Config/SchemaViolation"');
    expect(reporter.stderr).toBe('');
  });

  it.each([
    [['lint', '--fail-on', 'loud']],
    [['lint', '--format', 'yaml']],
    [['frobnicate']],
    [[]],
  ])('exits 2 on invalid usage: %j', async (args) => {
    const { exitCode, requests } = await runCli(args);

    expect(exitCode).toBe(ExitCode.usage);
    expect(requests).toEqual([]);
  });

  it('answers a later-phase command with "lands in phase N" and exit 2', async () => {
    const { exitCode, reporter } = await runCli(['diff', 'main', '--breaking']);

    expect(exitCode).toBe(ExitCode.usage);
    expect(reporter.stderr).toBe('error: stainlex diff lands in phase 2 (F41).\n');
  });

  it('prints the version and exits 0', async () => {
    const { exitCode, reporter } = await runCli(['--version']);

    expect(exitCode).toBe(ExitCode.success);
    expect(reporter.stdout).toBe('9.9.9\n');
  });

  it("exits with a DomainException's own code", async () => {
    const stop = new PipelineStoppedException({
      code: 'OpenAPISpecFatalError',
      severity: DiagnosticSeverity.fatal,
      message: 'gone',
      location: { spec: null, config: null },
      target: null,
      fix: null,
    });

    const { exitCode, reporter } = await runCli(['build'], () => Promise.reject(stop));

    expect(exitCode).toBe(ExitCode.failed);
    expect(reporter.stderr).toContain('gone');
  });

  it('exits 3 on an internal fault, with the stack only under --debug', async () => {
    const fault = (): Promise<IBuildOutcome> => Promise.reject(new TypeError('a stainlex bug'));

    const plain = await runCli(['build'], fault);
    const debug = await runCli(['build', '--debug'], fault);

    expect(plain.exitCode).toBe(ExitCode.internal);
    expect(plain.reporter.stderr).toContain('internal error: a stainlex bug');
    expect(plain.reporter.stderr).not.toContain('cli-program.service.spec');
    expect(debug.exitCode).toBe(ExitCode.internal);
    expect(debug.reporter.stderr).toContain('cli-program.service.spec');
  });
});
