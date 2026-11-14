import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IActionInputs } from './i-action-inputs.js';

/**
 * Runs one action mode. M6 tasks 586 to 592 each add one.
 */
export interface IActionModeRunner {
  /**
   * Runs the mode.
   *
   * @param inputs - the action's inputs.
   * @returns the mode's diagnostics, which `fail_on` then judges.
   */
  run(inputs: IActionInputs): Promise<readonly IDiagnostic[]>;
}
