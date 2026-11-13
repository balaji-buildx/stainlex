import type { IPythonCodeBlock } from './i-python-code-block.js';

/**
 * What a `types/` module declares, before it is placed: its exported name, `__all__` and statements.
 */
export interface IPythonModuleBody {
  /** The one name the types package re-exports from it. */
  exportedName: string;
  /** The names `__all__` lists, in order. */
  publicNames: readonly string[];
  /** The module's statements, in order. */
  blocks: readonly IPythonCodeBlock[];
}
