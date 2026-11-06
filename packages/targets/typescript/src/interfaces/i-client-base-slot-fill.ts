import type { ClientBaseSlot } from '../enums/client-base-slot.enum.js';

/**
 * The code one slot of the client base template is filled with.
 */
export interface IClientBaseSlotFill {
  /** The slot filled. */
  slot: ClientBaseSlot;
  /**
   * The code written in place of the slot's markers and stand-in, verbatim. `''` is a legal empty
   * fill: a block slot then leaves no line, which differs from no fill at all.
   */
  code: string;
}
