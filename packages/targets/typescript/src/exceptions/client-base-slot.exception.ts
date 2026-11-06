import { ClientBaseSlotFault } from '../enums/client-base-slot-fault.enum.js';

/** What each fault means, in the exception's message. */
const faultDescriptions: Record<ClientBaseSlotFault, string> = {
  [ClientBaseSlotFault.missing]: 'has no marker in the client base template',
  [ClientBaseSlotFault.duplicate]: 'is marked more than once in the client base template',
  [ClientBaseSlotFault.unknown]:
    'is marked in the client base template but is not a ClientBaseSlot',
  [ClientBaseSlotFault.unfilled]: 'has no fill',
  [ClientBaseSlotFault.filledTwice]: 'is filled by more than one slot writer',
  [ClientBaseSlotFault.leftover]:
    'has a marker the slot engine cannot read: an unclosed or nested block, a stray end, or a value with no stand-in token',
};

/**
 * Raised when the client base template's slots and their fills do not match one for one (D71).
 *
 * @remarks
 * Deliberately not a `DomainException`: no user input can cause this. The markers are read from the
 * template stainlex ships, before any fill is inserted, so a user's text in a fill is never read as a
 * marker. It is a mistake in stainlex, so it is an internal fault and the CLI exits `3`, never `1`.
 */
export class ClientBaseSlotException extends Error {
  /**
   * @param slot - the slot at fault, as its marker or `ClientBaseSlot` names it.
   * @param fault - what is wrong with it.
   */
  constructor(
    readonly slot: string,
    readonly fault: ClientBaseSlotFault,
  ) {
    super(`Client base slot '${slot}' ${faultDescriptions[fault]} (${fault})`);
    this.name = new.target.name;
  }
}
