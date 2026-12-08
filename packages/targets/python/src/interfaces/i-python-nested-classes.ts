import type { IPythonCodeBlock } from './i-python-code-block.js';

/**
 * The classes of the inline objects a class holds.
 */
export interface IPythonNestedClasses {
  /** The classes, in the order the module declares them. */
  blocks: readonly IPythonCodeBlock[];
  /** Their names, in the order `__all__` lists them. */
  names: readonly string[];
}
