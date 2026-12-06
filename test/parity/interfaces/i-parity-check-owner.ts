import type { ParityCheckKind } from '@stainlex/migrate';

/**
 * Who owns one check's open rows when that owner is not the fixture's (task 639 round 4c): for
 * example a check 3 that phase 3 owns under D108 while the fix rounds own check 2.
 */
export interface IParityCheckOwner {
  /** The check. */
  check: ParityCheckKind;
  /** Who owns its rows: a phase, or the feature and rounds that fix them. */
  owner: string;
  /** Why `owner` owns them. */
  ownerReason: string;
}
