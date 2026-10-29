import { DomainException } from '@stainlex/diagnostics';

import type { ILaterPhaseCommand } from '../interfaces/i-later-phase-command.js';

/**
 * Raised when a command F42 specifies is run before its feature has landed.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing ran, and the same command works once its phase lands.
 */
export class CommandNotYetAvailableException extends DomainException {
  readonly code = 'commandNotYetAvailable';

  readonly exitCode = 2;

  /**
   * @param command - the command that was run.
   */
  constructor(readonly command: ILaterPhaseCommand) {
    super(`stainlex ${command.name} lands in phase ${command.phase} (${command.feature}).`);
  }
}
