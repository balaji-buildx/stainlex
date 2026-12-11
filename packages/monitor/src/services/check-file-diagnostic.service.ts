import type { KeyPathService } from '@stainlex/config';
import type { DiagnosticSeverity, IConfigLocation, IDiagnostic } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

/** A sequence index among a node's segments. */
const indexSegmentPattern = /^\d+$/;

/** Builds the located `Monitor/*` diagnostics the loader raises. */
export class CheckFileDiagnosticService {
  /**
   * @param keyPathService - writes a node's key path, `steps[0].assert[1].path`.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Finds where a node sits in its file.
   *
   * @param path - the file's path.
   * @param positions - the file's parsed positions.
   * @param segments - mapping keys and sequence indexes from the root.
   * @returns the node's line and column; when the node is absent (a missing required key), its nearest ancestor
   *   that exists, down to line 1 column 1.
   */
  locate(path: string, positions: IParsedYaml, segments: readonly string[]): IConfigLocation {
    for (let length = segments.length; length >= 0; length -= 1) {
      const position = positions.positionOf(segments.slice(0, length));
      if (position !== null) {
        return { ...position, keyPath: this.formatKeyPath(segments.slice(0, length)) };
      }
    }
    return { file: path, line: 1, column: 1, keyPath: '' };
  }

  /**
   * Builds one diagnostic.
   *
   * @param code - a `Monitor/*` code.
   * @param severity - one the code allows.
   * @param message - what is wrong, never a secret's value.
   * @param location - where, from {@link locate}.
   * @returns the diagnostic, with no target and no fix.
   */
  build(
    code: string,
    severity: DiagnosticSeverity,
    message: string,
    location: IConfigLocation,
  ): IDiagnostic {
    return {
      code,
      severity,
      message,
      location: { spec: null, config: location, surface: null },
      target: null,
      fix: null,
    };
  }

  private formatKeyPath(segments: readonly string[]): string {
    return this.keyPathService.format(
      segments.map((segment) => (indexSegmentPattern.test(segment) ? `[${segment}]` : segment)),
    );
  }
}
