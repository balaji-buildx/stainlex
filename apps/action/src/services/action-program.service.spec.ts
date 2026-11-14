import { join } from 'node:path';

import {
  createDiagnosticsModule,
  DiagnosticSeverity,
  type DomainException,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { hostedServiceActionInputs } from '@stainlex/repo';
import { describe, expect, it } from 'vitest';

import { ActionExitCode } from '../enums/action-exit-code.enum.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { ActionInputInvalidException } from '../exceptions/action-input-invalid.exception.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import { ActionInputService } from './action-input.service.js';
import { ActionProgramService } from './action-program.service.js';
import { CapturingActionReporter } from './action-reporter.spec-support.js';
import type { ActionReporterService } from './action-reporter.service.js';

/** A mode runner that returns fixed diagnostics, standing in for tasks 586 to 592. */
class FixedModeRunner implements IActionModeRunner {
  constructor(
    private readonly diagnostics: readonly IDiagnostic[],
    private readonly error: DomainException | null = null,
  ) {}

  run(): Promise<IActionModeOutcome> {
    return Promise.resolve({ diagnostics: this.diagnostics, error: this.error });
  }
}

const warning: IDiagnostic = {
  code: 'Action/CommitMessageUnreadable',
  severity: DiagnosticSeverity.warning,
  message: 'An edited commit message block could not be read.',
  location: { spec: null, config: null, surface: null },
  target: null,
  fix: null,
};

const buildEntry = join('/action', 'dist', ActionMode.build, 'index.mjs');

function createProgram(
  reporter: ActionReporterService,
  runners: ReadonlyMap<ActionMode, IActionModeRunner>,
): ActionProgramService {
  return new ActionProgramService(
    new ActionInputService(),
    createDiagnosticsModule(),
    reporter,
    runners,
  );
}

describe('ActionProgramService', () => {
  it('fail_on: warning with a Warning exits non-zero, and never exits 0', async () => {
    const runners = new Map([[ActionMode.build, new FixedModeRunner([warning])]]);

    const failing = await createProgram(new CapturingActionReporter(), runners).run(buildEntry, {
      INPUT_FAIL_ON: 'warning',
    });
    const passing = await createProgram(new CapturingActionReporter(), runners).run(buildEntry, {
      INPUT_FAIL_ON: 'never',
    });

    expect(failing).toBe(ActionExitCode.failed);
    expect(passing).toBe(ActionExitCode.success);
  });

  it('reports the input Notes with the mode diagnostics, and the Notes alone pass under error', async () => {
    const reporter = new CapturingActionReporter();
    const environment = Object.fromEntries(
      hostedServiceActionInputs.map((name) => [`INPUT_${name.toUpperCase()}`, 'set']),
    );

    const exitCode = await createProgram(
      reporter,
      new Map([[ActionMode.build, new FixedModeRunner([])]]),
    ).run(buildEntry, environment);

    const reported = JSON.parse(reporter.stdout) as IDiagnostic[];
    expect(reported.map((diagnostic) => diagnostic.code)).toEqual(
      hostedServiceActionInputs.map(() => 'Migration/HostedServiceKey'),
    );
    expect(exitCode).toBe(ActionExitCode.success);
  });

  it('reports the diagnostics of a run that failed, then its error, with the error�s exit code', async () => {
    const reporter = new CapturingActionReporter();
    const failure = new ActionInputInvalidException('fail_on', 'x', ['y']);

    const exitCode = await createProgram(
      reporter,
      new Map([[ActionMode.build, new FixedModeRunner([warning], failure)]]),
    ).run(buildEntry, {});

    expect((JSON.parse(reporter.stdout) as IDiagnostic[]).map((entry) => entry.code)).toEqual([
      warning.code,
    ]);
    expect(reporter.stderr).toContain('fail_on');
    expect(exitCode).toBe(ActionExitCode.usage);
  });

  it('a mode that has not landed is invalid usage, reported on stderr', async () => {
    const reporter = new CapturingActionReporter();

    const exitCode = await createProgram(reporter, new Map()).run(buildEntry, {});

    expect(exitCode).toBe(ActionExitCode.usage);
    expect(reporter.stderr).toContain('build mode has not landed yet');
  });

  it('a bad input value is invalid usage', async () => {
    const reporter = new CapturingActionReporter();

    const exitCode = await createProgram(
      reporter,
      new Map([[ActionMode.build, new FixedModeRunner([])]]),
    ).run(buildEntry, { INPUT_FAIL_ON: 'sometimes' });

    expect(exitCode).toBe(ActionExitCode.usage);
    expect(reporter.stderr).toContain('fail_on');
  });

  it('anything other than a deliberate failure is an internal fault', async () => {
    const reporter = new CapturingActionReporter();
    const brokenRunner: IActionModeRunner = {
      run: () => Promise.reject(new Error('boom')),
    };

    const exitCode = await createProgram(reporter, new Map([[ActionMode.build, brokenRunner]])).run(
      buildEntry,
      {},
    );

    expect(exitCode).toBe(ActionExitCode.internal);
    expect(reporter.stderr).toContain('boom');
  });
});
