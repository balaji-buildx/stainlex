import { DomainException } from '@stainlex/diagnostics';

import type { ISourcePosition } from '../interfaces/i-source-position.js';

/**
 * Raised when a YAML or JSON file cannot be parsed at all.
 *
 * @remarks
 * A broken file is a problem with the user's input, so this is a `DomainException` exiting `1`,
 * never an internal fault. It is an exception rather than a diagnostic because no catalogued code
 * covers an unparsable config yet, and there is no data to carry on with: every later stage would
 * only report the same breakage again.
 */
export class YamlSyntaxException extends DomainException {
  readonly code = 'yamlSyntaxError';

  readonly exitCode = 1;

  /**
   * @param position - where the first syntax error starts.
   * @param reason - the parser's one-line description of the error.
   */
  constructor(
    readonly position: ISourcePosition,
    reason: string,
  ) {
    super(`${position.file}:${position.line}:${position.column}: ${reason}`);
  }
}
