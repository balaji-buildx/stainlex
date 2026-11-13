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
 * - Imports sorted by length (`length-sort`, `length-sort-straight`), the `as` names of a module
 *   combined on one line (`combine-as-imports`) and `typing_extensions` sorted with the standard
 *   library: `A pyproject.toml:272-275@40155da`, the same four lines in I and O
 *   (`I pyproject.toml:259-262@12b6674`, `O pyproject.toml:259-262@b90fe1f`). The linter selects
 *   only the import-sort rule, because only its fix is applied (task 312).
 * - `line-ending` is stainlex's own: output is LF on every platform (P3), so the WASM's `auto`
 *   default, which keeps CRLF input as CRLF, is never used.
 */
export const ruffSettings: IRuffSettings = {
  'line-length': 120,
  'target-version': 'py38',
  format: { 'docstring-code-format': true, 'line-ending': 'lf' },
  lint: {
    select: ['I'],
    isort: {
      'length-sort': true,
      'length-sort-straight': true,
      'combine-as-imports': true,
      'extra-standard-library': ['typing_extensions'],
    },
  },
};
