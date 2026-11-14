import { DomainException } from '@stainlex/diagnostics';

import type { ActionMode } from '../enums/action-mode.enum.js';

/**
 * Raised when a workflow uses a mode whose runner has not landed (M6 tasks 586 to 592).
 *
 * @remarks
 * Exit `2`, invalid usage, like the CLI's `CommandNotYetAvailableException`: nothing ran, and the
 * same workflow works once the mode lands.
 */
export class ActionModeNotYetAvailableException extends DomainException {
  readonly code = 'actionModeNotYetAvailable';

  readonly exitCode = 2;

  /**
   * @param mode - the mode the entry path selected.
   */
  constructor(readonly mode: ActionMode) {
    super(`The stainlex action's ${mode} mode has not landed yet.`);
  }
}
