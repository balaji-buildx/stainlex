import type { IRuffFormatSettings } from './i-ruff-format-settings.js';
import type { IRuffLintSettings } from './i-ruff-lint-settings.js';

/**
 * The settings the ruff WASM `Workspace` is built with: the subset of a `[tool.ruff]` table the
 * formatter needs.
 */
export interface IRuffSettings {
  /** The longest line the formatter aims for. */
  'line-length': number;
  /** The oldest Python the formatted code must parse on, which bounds the syntax ruff may write. */
  'target-version': string;
  /** The formatter's settings. */
  format: IRuffFormatSettings;
  /** The linter's settings, for the import-sort rule. */
  lint: IRuffLintSettings;
}
