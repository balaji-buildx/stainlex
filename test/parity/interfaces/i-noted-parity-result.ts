import type { IParityResult } from '@stainlex/migrate';

/**
 * A fixture's `parity-result.json` as the M7 parity proof keeps it: the runner's result with the
 * fixture's baseline note beside it, so a label such as an UNCONFIRMED generated/next pair travels
 * with the verdict.
 */
export interface INotedParityResult extends IParityResult {
  /** What the baseline is, as the fixture's input says. */
  baselineNote: string;
}
