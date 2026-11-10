/**
 * Where one slot sits in the client base template, as the slot engine reads it before any fill is
 * inserted.
 */
export interface IClientBaseSlotSite {
  /** The name the marker gives, read before it is checked against `ClientBaseSlot`. */
  slotName: string;
  /** The offset of the site's first character: the block's start-marker line, or the value marker. */
  start: number;
  /** The offset just past the site: past the end-marker line, or past the value's stand-in token. */
  end: number;
  /**
   * The text written after a non-empty fill: `'\n'` for a block whose end marker ends its line, so
   * the fill keeps its own line, and `''` otherwise.
   */
  fillTerminator: string;
  /**
   * What the template holds at the site between its markers: a block's lines, each ended by its
   * newline, or a value's stand-in token. A `null` fill writes it back.
   */
  standIn: string;
}
