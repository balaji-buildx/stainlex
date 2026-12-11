import { readFileSync } from 'node:fs';

import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import {
  type IParsedYaml,
  type ISourcePosition,
  type YamlSourceService,
  YamlSyntaxException,
} from '@stainlex/source-positions';

import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';

/** Reads one monitor file into parsed YAML with source positions. */
export class CheckFileReaderService {
  /**
   * @param yamlSourceService - parses the bytes and finds every node's position.
   * @param checkFileDiagnosticService - builds the diagnostics.
   */
  constructor(
    private readonly yamlSourceService: YamlSourceService,
    private readonly checkFileDiagnosticService: CheckFileDiagnosticService,
  ) {}

  /**
   * Reads and parses one file.
   *
   * @param path - the file's path. A file that cannot be read throws the file system's error.
   * @param diagnostics - receives a `Monitor/CheckFileInvalid` Error at the position of a syntax error or of
   *   each repeated key.
   * @returns the parsed file, or `null` after such an Error.
   */
  read(path: string, diagnostics: IDiagnostic[]): IParsedYaml | null {
    try {
      const positions = this.yamlSourceService.parse(path, readFileSync(path));
      const repeated = positions.duplicateKeys.map((duplicate) =>
        this.invalid(
          `The key "${duplicate.segments.at(-1) ?? ''}" is written twice.`,
          duplicate.position,
        ),
      );
      diagnostics.push(...repeated);
      return repeated.length > 0 ? null : positions;
    } catch (error) {
      if (!(error instanceof YamlSyntaxException)) {
        throw error;
      }
      diagnostics.push(
        this.invalid(`The file is not well-formed YAML: ${error.reason}.`, error.position),
      );
      return null;
    }
  }

  private invalid(message: string, position: ISourcePosition): IDiagnostic {
    return this.checkFileDiagnosticService.build(
      'Monitor/CheckFileInvalid',
      DiagnosticSeverity.error,
      message,
      { ...position, keyPath: '' },
    );
  }
}
