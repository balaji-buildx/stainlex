import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a file given to `monitor import runscope` is not a Runscope export: it cannot be read, is not JSON,
 * or is not a test export, an array of them or an environment (diagnostic `Monitor/ImportFileInvalid`).
 *
 * @remarks
 * Exit `1`, a diagnostic: the user's input is at fault. Nothing is imported.
 */
export class ImportFileInvalidException extends DomainException {
  readonly code = 'Monitor/ImportFileInvalid';

  readonly exitCode = 1;

  /**
   * @param path - the file.
   * @param pointer - the JSON Pointer to the part that is wrong; empty for the whole document.
   * @param reason - what is wrong, in the user's terms.
   */
  constructor(
    readonly path: string,
    readonly pointer: string,
    reason: string,
  ) {
    super(`${path}${pointer === '' ? '' : ` at ${pointer}`} is not a Runscope export: ${reason}.`, [
      path,
    ]);
  }
}
