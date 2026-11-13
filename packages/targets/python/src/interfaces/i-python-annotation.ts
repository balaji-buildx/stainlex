import type { IPythonImport } from './i-python-import.js';

/**
 * A Python type annotation and the imports its text needs.
 */
export interface IPythonAnnotation {
  /** The annotation, such as `Optional[List[str]]`. */
  text: string;
  /** Every name the text uses that the module must import, possibly repeated. */
  imports: readonly IPythonImport[];
}
