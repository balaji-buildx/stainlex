import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

import { JsonPathUnsupportedException } from '../exceptions/json-path-unsupported.exception.js';
import type { IJsonPathSite } from '../interfaces/i-json-path-site.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import type { JsonPathService } from './json-path.service.js';

/** A cron expression has these many fields: minute, hour, day of month, month, day of week. */
const cronFieldCount = 5;

/** Checks what the JSON schema cannot: the cron field count and every JSONPath. */
export class CheckFileSemanticService {
  /**
   * @param diagnosticService - locates and builds the diagnostics.
   * @param jsonPathService - parses the paths.
   */
  constructor(
    private readonly diagnosticService: CheckFileDiagnosticService,
    private readonly jsonPathService: JsonPathService,
  ) {}

  /**
   * Checks a schema-valid check file.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns `Monitor/ScheduleInvalid` for a cron without exactly five fields, and `Monitor/JsonPathUnsupported`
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
    if (cron === undefined || cron.trim().split(/\s+/).length === cronFieldCount) {
      return [];
    }
    return [
      this.diagnosticService.build(
        'Monitor/ScheduleInvalid',
        DiagnosticSeverity.error,
        `The cron expression "${cron}" must have five fields: minute, hour, day of month, month, day of week.`,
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
