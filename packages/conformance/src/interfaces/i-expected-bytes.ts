/**
 * A check on a body's or a part's bytes: they are the byte cycle of a length (M2b task 64).
 *
 * @remarks
 * The size and the SHA-256 are compared, so the scenario never has to state a hash.
 */
export interface IExpectedBytes {
  /** The length of the byte cycle the bytes must equal. */
  byteCycleSize: number;
}
