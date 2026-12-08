import type { IRuffIsortSettings } from './i-ruff-isort-settings.js';

/**
 * The `lint` table of ruff's settings, as the WASM `Workspace` takes it.
 */
export interface IRuffLintSettings {
  /** The rule codes checked: only the import-sort rule, whose fix the formatter applies. */
  select: string[];
  /** The import-sort settings. */
  isort: IRuffIsortSettings;
}
