/**
 * Where a Python SDK tree's own packages are imported from.
 */
export interface IPythonImportRoot {
  /** The directory that goes on `PYTHONPATH`: the tree's `src` for a src layout, else the tree. */
  readonly importRoot: string;
  /** The top-level packages directly under it (each a directory with `__init__.py`), sorted. */
  readonly packages: readonly string[];
}
