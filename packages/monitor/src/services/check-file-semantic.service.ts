import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

import { JsonPathUnsupportedException } from '../exceptions/json-path-unsupported.exception.js';
import type { IJsonPathSite } from '../interfaces/i-json-path-site.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import type { JsonPathService } from './json-path.service.js';
import type { ScheduleService } from './schedule.service.js';

/** Checks what the JSON schema cannot: the cron expression and every JSONPath. */
export class CheckFileSemanticService {
  /**
   * @param diagnosticService - locates and builds the diagnostics.
   * @param jsonPathService - parses the paths.
   * @param scheduleService - validates the cron expression.
   */
  constructor(
    private readonly diagnosticService: CheckFileDiagnosticService,
    private readonly jsonPathService: JsonPathService,
    private readonly scheduleService: ScheduleService,
  ) {}

  /**
   * Checks a schema-valid check file.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns `Monitor/ScheduleInvalid` for a cron that is not five numeric fields or never fires, and `Monitor/JsonPathUnsupported`
   *   for an assertion or extraction path outside the subset; all are Errors.
   */
  inspect(path: string, positions: IParsedYaml, file: IMonitorCheckFile): IDiagnostic[] {
    return [
      ...this.inspectCron(path, positions, file),
      ...this.listJsonPathSites(file).flatMap((site) =>
        this.inspectJsonPath(path, positions, site),
      ),
    ];
  }

  /** Every `path` of an assertion and of an extraction, in file order. */
  private listJsonPathSites(file: IMonitorCheckFile): IJsonPathSite[] {
    return file.steps.flatMap((step, stepIndex) => [
      ...(step.assert ?? []).map((assertion, index) => ({
        jsonPath: assertion.path,
        segments: ['steps', String(stepIndex), 'assert', String(index), 'path'],
      })),
      ...(step.extract ?? []).map((extraction, index) => ({
        jsonPath: extraction.path,
        segments: ['steps', String(stepIndex), 'extract', String(index), 'path'],
      })),
    ]);
  }

  private inspectCron(
    path: string,
    positions: IParsedYaml,
    file: IMonitorCheckFile,
  ): IDiagnostic[] {
    const cron = file.schedule?.cron;
    const problem = cron === undefined ? null : this.scheduleService.validateCron(cron);
    if (problem === null) {
      return [];
    }
    return [
      this.diagnosticService.build(
        'Monitor/ScheduleInvalid',
        DiagnosticSeverity.error,
        problem,
        this.diagnosticService.locate(path, positions, ['schedule', 'cron']),
      ),
    ];
  }

  private inspectJsonPath(
    path: string,
    positions: IParsedYaml,
    { jsonPath, segments }: IJsonPathSite,
  ): IDiagnostic[] {
    if (jsonPath === undefined) {
      return [];
    }
    try {
      this.jsonPathService.parse(jsonPath);
      return [];
    } catch (error) {
      if (!(error instanceof JsonPathUnsupportedException)) {
        throw error;
      }
      return [
        this.diagnosticService.build(
          error.code,
          DiagnosticSeverity.error,
          error.message,
          this.diagnosticService.locate(path, positions, segments),
        ),
      ];
    }
  }
}
