import type { IPythonImport } from './i-python-import.js';

/**
 * A top-level statement of a generated module, such as a class or a `TypeAlias`, with the imports
 * its text needs.
 */
export interface IPythonCodeBlock {
  /** The statement's lines, unindented at the top. */
  lines: readonly string[];
  /** Every name the lines use that the module must import, possibly repeated. */
  imports: readonly IPythonImport[];
}
