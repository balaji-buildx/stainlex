import type { ICheckUseFailure } from './i-check-use-failure.js';
import type { ILoadedCheck } from './i-loaded-check.js';

/** The loaded checks with every `use` step replaced by the steps it names (F48, 2026-12-12). */
export interface ICheckUseExpansion {
  /** The checks whose uses all expanded, in the order given. */
  checks: ILoadedCheck[];
  /** One per check left out, at its first `use` step that failed. */
  failures: ICheckUseFailure[];
}
