import type { ICheckUseProblem } from './i-check-use-problem.js';
import type { ILoadedCheck } from './i-loaded-check.js';

/** A check left out because one of its `use` steps cannot be expanded (F48, 2026-12-12). */
export interface ICheckUseFailure extends ICheckUseProblem {
  /** The check whose `use` step failed. */
  check: ILoadedCheck;
  /** The 0-based position of that step in the check file's `steps`. */
  position: number;
}
