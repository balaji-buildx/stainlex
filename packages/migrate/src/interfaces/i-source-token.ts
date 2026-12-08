/**
 * One step of the drift's comment removal: the text kept for a piece of source, and where the next
 * piece starts.
 */
export interface ISourceToken {
  /** The text kept: the piece itself, or nothing for a removed comment. */
  text: string;
  /** The index just after the piece. */
  end: number;
}
