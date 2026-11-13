import type { RuntimeTemplateSlot } from '../enums/runtime-template-slot.enum.js';

/** The code one slot of a Python runtime template is filled with. */
export interface IRuntimeSlotFill {
  /** The slot filled. */
  slot: RuntimeTemplateSlot;
  /**
   * The lines written in place of the markers and the stand-in, unindented: each takes the marker's
   * indentation. An empty list removes the block. `null` keeps the template's own stand-in.
   */
  lines: readonly string[] | null;
}
