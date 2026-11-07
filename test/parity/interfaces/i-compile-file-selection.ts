/**
 * The pinned test files the compile case reads, split into those it compiles and those it leaves out.
 */
export interface ICompileFileSelection {
  /** Every pinned `tests/api-resources` file, by repository path. */
  readFiles: readonly string[];
  /** The ones compiled, by repository path. */
  compiledFiles: readonly string[];
  /** The ones left out, by repository path. */
  excludedFiles: readonly string[];
  /** The support files the compiled tests import (`tests/lib/mock-fetch.ts`), copied beside them. */
  supportFiles: readonly string[];
}
