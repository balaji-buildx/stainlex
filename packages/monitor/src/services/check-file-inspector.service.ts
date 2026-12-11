import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import type { CheckFileSemanticService } from './check-file-semantic.service.js';
import type { LiteralSecretScannerService } from './literal-secret-scanner.service.js';

/** Runs every check on a schema-valid check file that the JSON schema cannot. */
export class CheckFileInspectorService {
  /**
   * @param checkFileSemanticService - cron and JSONPath.
   * @param literalSecretScannerService - literal secrets.
   * @param checkFileDiagnosticService - builds the duplicate-name diagnostic.
   */
  constructor(
    private readonly checkFileSemanticService: CheckFileSemanticService,
    private readonly literalSecretScannerService: LiteralSecretScannerService,
    private readonly checkFileDiagnosticService: CheckFileDiagnosticService,
  ) {}

  /**
   * Inspects one validated check file.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns the Errors of cron and JSONPath and the literal-secret Warnings.
   */
  inspect(path: string, positions: IParsedYaml, file: IMonitorCheckFile): IDiagnostic[] {
    return [
      ...this.checkFileSemanticService.inspect(path, positions, file),
      ...this.literalSecretScannerService.scan(path, positions, file),
    ];
  }

  /**
   * Inspects a validated `environments.yml`.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns the literal-secret Warnings.
   */
  inspectEnvironments(
    path: string,
    positions: IParsedYaml,
    file: IMonitorEnvironmentsFile,
  ): IDiagnostic[] {
    return this.literalSecretScannerService.scanEnvironments(path, positions, file);
  }

  /**
   * Builds the finding for a check whose name an earlier file already uses.
   *
   * @param check - the later check.
   * @param first - the earlier check that has the name.
   * @returns a `Monitor/CheckNameDuplicate` Error at the later file's `name`.
   */
  duplicateName(check: ILoadedCheck, first: ILoadedCheck): IDiagnostic {
    return this.checkFileDiagnosticService.build(
      'Monitor/CheckNameDuplicate',
      DiagnosticSeverity.error,
      `The check name "${check.file.name}" is already used by ${first.path}.`,
      this.checkFileDiagnosticService.locate(check.path, check.positions, ['name']),
    );
  }
}
