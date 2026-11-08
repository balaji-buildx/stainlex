/**
 * One compiler error in a README unit, as tsc printed it with `--pretty false`.
 */
export interface IReadmeBlockError {
  /** The README block the unit compiles: the `<n>` of `readme/<n>.ts`. */
  blockIndex: number;
  /** The unit's line, from 1. */
  line: number;
  /** The unit's column, from 1. */
  column: number;
  /** The compiler's code, for example `TS2339`. */
  code: string;
  /** The message, its continuation lines joined with spaces. */
  message: string;
}
