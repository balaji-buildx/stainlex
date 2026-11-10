import { DomainException } from '@stainlex/diagnostics';

/**
 * A check tool's output is not in the format its parser reads, so its failures cannot be listed.
 *
 * @remarks
 * Exit `1`: the usual cause is a tool that crashed or a version that prints something else, which the
 * user can fix.
 */
export class BaselineCheckOutputUnreadableException extends DomainException {
  readonly code = 'baselineCheckOutputUnreadable';

  readonly exitCode = 1;

  /**
   * @param tool - the tool whose output was read, such as `pyright`.
   * @param reason - what is wrong with it.
   */
  constructor(tool: string, reason: string) {
    super(`The ${tool} output could not be read: ${reason}.`);
  }
}
