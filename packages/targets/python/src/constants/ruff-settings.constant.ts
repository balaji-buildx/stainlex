import type { IRuffSettings } from '../interfaces/i-ruff-settings.js';

/** ruff's import-sort rule (isort's `I001`), whose fix the formatter applies before formatting. */
export const importSortRuleCode = 'I001';

/**
 * The ruff settings a Stainless Python SDK declares in its `pyproject.toml`, as far as formatting
 * reads them, plus LF line endings.
 *
 * @remarks
 * - Line length 120, docstring code formatting and `target-version = "py38"` (although the package
 *   requires 3.9): `A pyproject.toml:227-229@40155da`, the same text in I and O
 *   (`wiki/03-stainless-reference/python-output-observed-v1.md`, topic 2).
 * - Imports sorted by length (`length-sort`): `A pyproject.toml:272-273@40155da`, same topic. The
 *   linter selects only the import-sort rule, because only its fix is applied (task 312).
 * - `line-ending` is stainlex's own: output is LF on every platform (P3), so the WASM's `auto`
 *   default, which keeps CRLF input as CRLF, is never used.
 */
export const ruffSettings: IRuffSettings = {
  'line-length': 120,
  'target-version': 'py38',
  format: { 'docstring-code-format': true, 'line-ending': 'lf' },
  lint: { select: ['I'], isort: { 'length-sort': true } },
};
