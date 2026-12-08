/**
 * The `lint.isort` table of ruff's settings, as the WASM `Workspace` takes it.
 */
export interface IRuffIsortSettings {
  /** Sorts imports by the length of the module path before alphabetically. */
  'length-sort': boolean;
  /** Sorts straight `import x` lines by length too. */
  'length-sort-straight': boolean;
  /** Writes the `as` names of one module on one `from` line (`from .x import A as A, B as B`). */
  'combine-as-imports': boolean;
  /** Modules sorted with the standard library: `typing_extensions`. */
  'extra-standard-library': string[];
}
