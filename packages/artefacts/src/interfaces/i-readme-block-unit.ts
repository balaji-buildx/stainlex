import type { IOutputFile } from '@stainlex/writer-kit';

import type { IReadmeBlock } from './i-readme-block.js';

/**
 * One README block made a compile unit of its own: the block behind a preamble that supplies what
 * a snippet assumes (OD-61).
 */
export interface IReadmeBlockUnit {
  /** The block the unit compiles. */
  block: IReadmeBlock;
  /** The unit, at `readme/<n>.ts` relative to the check-only config directory. */
  file: IOutputFile;
  /**
   * How many lines the preamble puts above the block, so a compiler line maps back to a README
   * line: `startLine + (unitLine - preambleLineCount - 1)`.
   */
  preambleLineCount: number;
}
