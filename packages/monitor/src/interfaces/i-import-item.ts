import type { ImportConversion } from '../enums/import-conversion.enum.js';

/**
 * One finding of the Runscope import: a value that converted, converted with changes, or needs attention (F48,
 * appendix F.1 and C.4; appendix 2 K.5).
 */
export interface IImportItem {
  /** The test the item belongs to; `countFidelity` groups per test. */
  testName: string;
  /** The index of the step the item belongs to; `null` for an item outside a step, such as an environment. */
  stepIndex: number | null;
  /** The RFC 6901 JSON Pointer to the source value, for example `/steps/2/assertions/0/comparison`. */
  sourcePath: string;
  /** How faithfully the value converted. */
  conversion: ImportConversion;
  /** What was found and what it became; never a secret value. */
  reason: string;
  /**
   * What to do by hand, or `null` when nothing. An item with an action is listed under "Needs attention": every
   * `manual` item has one, and so has a converted item that rests on an UNCONFIRMED name.
   */
  action: string | null;
}
