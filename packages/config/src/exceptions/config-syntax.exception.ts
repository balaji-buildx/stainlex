import { DomainException } from '@stainlex/diagnostics';
import type { ISourcePosition } from '@stainlex/source-positions';

/**
 * Raised when the config file is not well-formed YAML or JSON.
 *
 * @remarks
 * Exit `1`: a problem with the user's input, never an internal fault (ruling R13). An exception
 * rather than a diagnostic for M0, because no catalogued code covers an unparsable config yet and
 * there is no data to carry on with. It wraps the source-positions package's plain
 * `YamlSyntaxException`, which knows where the error is but not what the file was for.
 */
export class ConfigSyntaxException extends DomainException {
  readonly code = 'configSyntaxError';

  readonly exitCode = 1;

  /**
   * @param position - where the first syntax error starts.
   * @param reason - the parser's one-line description of the error.
   */
  constructor(
    readonly position: ISourcePosition,
    reason: string,
  ) {
    super(
      `The config file ${position.file} is not well-formed YAML at line ${position.line}, column ${position.column}: ${reason}.`,
    );
  }
}
