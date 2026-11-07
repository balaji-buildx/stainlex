/**
 * The body of a scripted `binary` action: the byte cycle, written in pieces (M2b task 64).
 */
export interface IScriptedBinary {
  /** The body's length, in bytes. */
  size: number;
  /** How many bytes each write carries; the last may be shorter. */
  chunkSize: number;
  /**
   * When set, the server stops writing after this many bytes and keeps the socket open, never ending
   * the body; `stop` drops it. It must be below `size`, which the loader checks.
   */
  hangAfterBytes?: number;
}
