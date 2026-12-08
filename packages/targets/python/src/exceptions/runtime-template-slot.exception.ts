import { RuntimeTemplateSlotFault } from '../enums/runtime-template-slot-fault.enum.js';

/** What each fault means, in the exception's message. */
const faultDescriptions: Readonly<Record<RuntimeTemplateSlotFault, string>> = {
  [RuntimeTemplateSlotFault.missing]: 'has no marker in its template',
  [RuntimeTemplateSlotFault.unknown]: 'is marked in a template that has no such slot',
  [RuntimeTemplateSlotFault.leftover]:
    'has a marker left after filling: an unclosed or nested block, or a stray end',
};

/**
 * Raised when a Python runtime template's markers and its slots do not match one for one.
 *
 * @remarks
 * Not a `DomainException`: no user input can cause it. The markers are read from the templates
 * stainlex ships, before any fill is inserted, so a user's text in a fill is never read as a marker.
 * It is a mistake in stainlex, an internal fault.
 */
export class RuntimeTemplateSlotException extends Error {
  /**
   * @param slot - the slot at fault, as its marker or the slot set names it.
   * @param fault - what is wrong with it.
   */
  constructor(
    readonly slot: string,
    readonly fault: RuntimeTemplateSlotFault,
  ) {
    super(`Python runtime template slot '${slot}' ${faultDescriptions[fault]} (${fault})`);
    this.name = new.target.name;
  }
}
