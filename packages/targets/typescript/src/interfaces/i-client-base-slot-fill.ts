import type { ClientBaseSlot } from '../enums/client-base-slot.enum.js';

/**
 * The code one slot of a runtime code template is filled with.
 *
 * @typeParam TSlot - the template's own slot set: `ClientBaseSlot` for the client base template,
 * another set for another template (ruling 21-a).
 */
export interface IClientBaseSlotFill<TSlot extends string = ClientBaseSlot> {
  /** The slot filled. */
  slot: TSlot;
  /**
   * The code written in place of the slot's markers and stand-in, verbatim.
   *
   * - **A block fill** is whole lines with no trailing newline: the engine ends the last line, so a
   *   fill that already ends in `
` leaves a blank line. `''` is a legal empty fill and leaves no
   *   line, which differs from no fill at all.
   * - **A value fill** is a single expression that replaces the marker and its stand-in token. `''`
   *   is meaningful only for a block: on a value slot it leaves nothing where the value was.
   * - **`null`** keeps the template's own stand-in, with the markers removed: the slot is written
   *   as the template has it.
   */
  code: string | null;
}
