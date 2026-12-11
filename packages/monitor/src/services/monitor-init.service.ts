import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import {
  cronIntervalReference,
  environmentBlockSlot,
  environmentNoteSlot,
  installCommandSlot,
  monitorWorkflowTargets,
  runnerMinimumIntervalMs,
} from '../constants/monitor-workflow.constant.js';
import { MonitorCiProvider } from '../enums/monitor-ci-provider.enum.js';
import type { ICheckFileLoad } from '../interfaces/i-check-file-load.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorInitRequest } from '../interfaces/i-monitor-init-request.js';
import type { IMonitorWriteOutcome } from '../interfaces/i-monitor-write-outcome.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import type { CheckFileWriterService } from './check-file-writer.service.js';
import type { ScheduleService } from './schedule.service.js';

/**
 * Writes the scheduled CI workflow of `monitor init --ci` (F48, design §8.3, appendix §G).
 *
 * @remarks
 * The output is a pure function of the templates, the stainlex version and the environment names of the checks and
 * `environments.yml`, sorted,
 * so two runs write the same bytes. No secret value is ever read or written: each name appears only as a
 * `secrets.NAME` reference (GitHub) or in a comment (GitLab).
 */
export class MonitorInitService {
  /**
   * @param checkFileLoaderService - reads the checks whose environment names and schedules the workflow serves.
   * @param scheduleService - gives a cron check's interval.
   * @param checkFileWriterService - creates the workflow without overwriting; its target directory is the
   *   repository root.
   * @param cliVersion - the stainlex CLI's own version, which pins the install line (U-1).
   */
  constructor(
    private readonly checkFileLoaderService: CheckFileLoaderService,
    private readonly scheduleService: ScheduleService,
    private readonly checkFileWriterService: CheckFileWriterService,
    private readonly cliVersion: string,
  ) {}

  /**
   * Writes the workflow for a CI provider.
   *
   * @param request - the provider, the checks' directory and the output path.
   * @returns the outcome. Loader diagnostics and one `Monitor/ScheduleBelowRunnerMinimum` warning per check under
   *   five minutes are included; a file already at the path raises `Monitor/InitTargetExists` and nothing is written.
   */
  init(request: IMonitorInitRequest): IMonitorWriteOutcome {
    const load = this.checkFileLoaderService.load(request.checkDirectory);
    const target = monitorWorkflowTargets[request.ci];
    const path = request.outputPath ?? target.defaultPath;
    const text = this.fillTemplate(request.ci, this.collectEnvironmentNames(load));
    const outcome = this.checkFileWriterService.writeAll([{ path, text, check: null }], false);
    const diagnostics = [
      ...load.diagnostics,
      ...load.checks.flatMap((check) => this.warnIfBelowMinimum(check)),
      ...outcome.diagnostics.map((diagnostic) => this.toInitDiagnostic(diagnostic, path)),
    ];
    return {
      ...outcome,
      diagnostics,
      isFailing: diagnostics.some((diagnostic) => diagnostic.severity === DiagnosticSeverity.error),
    };
  }

  /** @returns every environment name the checks and `environments.yml` use, sorted and without repeats. */
  private collectEnvironmentNames(load: ICheckFileLoad): string[] {
    const names = [
      ...load.checks.flatMap((check) => check.environmentNames),
      ...load.environmentNames,
    ];
    return [...new Set(names)].sort();
  }

  /**
   * @param ci - the provider.
   * @param names - the sorted environment names.
   * @returns the template with its slots filled, LF.
   */
  private fillTemplate(ci: MonitorCiProvider, names: readonly string[]): string {
    const template = readFileSync(
      fileURLToPath(
        new URL(`../../templates/${monitorWorkflowTargets[ci].templateFileName}`, import.meta.url),
      ),
      'utf8',
    ).replaceAll('\r\n', '\n');
    const environmentSlot =
      ci === MonitorCiProvider.github ? environmentBlockSlot : environmentNoteSlot;
    const environment =
      ci === MonitorCiProvider.github
        ? this.renderSecretsBlock(names)
        : this.renderVariablesNote(names);
    return template
      .replace(`${environmentSlot}\n`, environment === '' ? '' : `${environment}\n`)
      .replaceAll(installCommandSlot, `npx --yes @stainlex/cli@${this.cliVersion}`);
  }

  /** @returns the run step's `env:` block mapping each name from `secrets`, or `''` for none. */
  private renderSecretsBlock(names: readonly string[]): string {
    if (names.length === 0) {
      return '';
    }
    const lines = names.map((name) => `          ${name}: \${{ secrets.${name} }}`);
    return ['        env:', ...lines].join('\n');
  }

  /** @returns a comment naming the CI variables to define, or `''` for none. */
  private renderVariablesNote(names: readonly string[]): string {
    if (names.length === 0) {
      return '';
    }
    return `#\n# Define these CI/CD variables in the project settings: ${names.join(', ')}.`;
  }

  /** @returns a warning when the check's schedule fires more often than the workflow runs. */
  private warnIfBelowMinimum(check: ILoadedCheck): IDiagnostic[] {
    const schedule = check.schedule;
    if (schedule === null) {
      return [];
    }
    const intervalMs =
      schedule.everyMs ?? this.scheduleService.intervalMs(schedule, cronIntervalReference);
    if (intervalMs >= runnerMinimumIntervalMs) {
      return [];
    }
    return [
      this.buildDiagnostic(
        'Monitor/ScheduleBelowRunnerMinimum',
        DiagnosticSeverity.warning,
        `${check.path}: the check "${check.file.name}" is scheduled every ${intervalMs / 1000}s, but the CI workflow runs every ${runnerMinimumIntervalMs / 60_000} minutes, so it runs at most that often.`,
      ),
    ];
  }

  /** @returns the writer's refusal as `Monitor/InitTargetExists`; any other diagnostic unchanged. */
  private toInitDiagnostic(diagnostic: IDiagnostic, path: string): IDiagnostic {
    if (diagnostic.code !== 'Monitor/ImportTargetExists') {
      return diagnostic;
    }
    return this.buildDiagnostic(
      'Monitor/InitTargetExists',
      DiagnosticSeverity.error,
      `${path} already exists and was not overwritten. Delete it or choose another path with --output.`,
    );
  }

  private buildDiagnostic(
    code: string,
    severity: DiagnosticSeverity,
    message: string,
  ): IDiagnostic {
    return {
      code,
      severity,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    };
  }
}
