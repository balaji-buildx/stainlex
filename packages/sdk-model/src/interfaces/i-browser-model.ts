import type { BrowserState } from '../enums/browser-state.enum.js';
import type { IHeaderEntryModel } from './i-header-entry-model.js';

/**
 * How the client treats a browser-like runtime, from `targets.typescript.options.browser` (F21
 * acceptance 6, M2c task 117).
 */
export interface IBrowserModel {
  /** Whether construction there is allowed, refused, or allowed only on the caller's opt-in. */
  state: BrowserState;
  /**
   * The text of the error a refused construction throws, from `browser.message`, or `null` when the
   * config sets none and the target writes its own.
   */
  message: string | null;
  /**
   * The headers every request sends from a browser-like runtime, from `browser.headers`, in the
   * config's source order. A header whose value is not a string is reported and left out.
   */
  headers: readonly IHeaderEntryModel[];
}
