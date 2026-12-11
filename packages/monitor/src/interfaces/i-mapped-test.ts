import type { IImportItem } from './i-import-item.js';
import type { ISecretMoveOutcome } from './i-secret-move-outcome.js';

/**
 * One Runscope test after the spec-support import pipeline mapped it and moved its secrets (F48 task 960).
 */
export interface IMappedTest {
  /** The mapper findings for the test, its steps, scripts and environments; the secret items are in `moved`. */
  items: IImportItem[];
  /** The mapped files with their secrets moved; whether the check has steps is for the caller to decide. */
  moved: ISecretMoveOutcome;
}
