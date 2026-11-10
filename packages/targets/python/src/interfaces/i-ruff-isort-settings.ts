/**
 * The `lint.isort` table of ruff's settings, as the WASM `Workspace` takes it.
 */
export interface IRuffIsortSettings {
  /** Sorts imports by the length of the module path before alphabetically. */
  'length-sort': boolean;
}
