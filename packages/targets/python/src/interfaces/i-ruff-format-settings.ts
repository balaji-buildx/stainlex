/**
 * The `format` table of ruff's settings, as the WASM `Workspace` takes it (keys in ruff's own
 * kebab-case spelling).
 */
export interface IRuffFormatSettings {
  /** Formats the code examples inside docstrings too. */
  'docstring-code-format': boolean;
  /** The line ending written, whatever the input used. */
  'line-ending': 'lf';
}
