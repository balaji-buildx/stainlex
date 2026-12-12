import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import {
  type IParsedYaml,
  type ISourcePosition,
  type YamlSourceService,
  YamlSyntaxException,
} from '@stainlex/source-positions';

import type { IMonitorFileSource } from '../ports/monitor-file-source.port.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';

/** Reads one monitor file into parsed YAML with source positions. */
export class CheckFileReaderService {
  /**
   * @param yamlSourceService - parses the bytes and finds every node's position.
   * @param checkFileDiagnosticService - builds the diagnostics.
   * @param fileSource - reads each file's bytes.
   */
  constructor(
    private readonly yamlSourceService: YamlSourceService,
    private readonly checkFileDiagnosticService: CheckFileDiagnosticService,
    private readonly fileSource: IMonitorFileSource,
  ) {}

  /**
   * Lists every file under the monitors directory.
   *
   * @param root - the directory; a missing one throws the file system's error.
   * @returns each path as `<root>/<relative path>` with `/`, sorted.
   */
  list(root: string): readonly string[] {
    return this.fileSource.listFiles(root);
  }

  /**
   * Tells whether a monitor file exists.
   *
   * @param path - the file's path.
   * @returns `true` when it is there.
   */
  exists(path: string): boolean {
    return this.fileSource.exists(path);
  }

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
      const positions = this.yamlSourceService.parse(path, this.fileSource.readFile(path));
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
